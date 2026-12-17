import {
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
  useEffect,
  useMemo,
} from "react";
import {
  useForm,
  type DefaultValues,
  type FieldValues,
  type Resolver,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import type {
  FormEngineProps,
  FormFieldset,
  FormStepConfig,
  FormViewMode,
  FormOrientation,
  FormDensity,
  FormSubmitResult,
} from "./types";
import {
  extractFieldsList,
  useRehydratedDefaults,
  useFormUrlSync,
} from "./url-sync";
import {
  compileFieldsToZodSchema,
  compileFormDefinition,
  getVisibleSubmittableFields,
  isComputedField,
  stripHiddenAndComputedValues,
} from "./schema-compiler";
import { defaultEncryptionProvider, toMultipartFormData } from "./encryption";
import { MasterView } from "./views/master-view";
import { PlainView } from "./views/plain-view";
import { WizardView } from "./views/wizard-view";
import { TabsView } from "./views/tabs-view";
import { DrawerView } from "./views/drawer-view";
import { FormToolbarControls } from "./views/view-switcher";
import { toast } from "@/components/ui/toast-api";
import { cn } from "@/lib/utils";

function FormViewBody({
  currentView,
  normalizedSteps,
  normalizedFieldsets,
  normalizedSidebarFieldsets,
  propInlines,
  form,
  sidebar,
  renderedHeader,
  onStepChange,
  currentOrientation,
  currentDensity,
  effectiveColumns,
  showRequiredIndicator,
}: {
  currentView: FormViewMode;
  normalizedSteps: FormStepConfig<any>[];
  normalizedFieldsets: FormFieldset<any>[];
  normalizedSidebarFieldsets: FormFieldset<any>[];
  propInlines: any;
  form: any;
  sidebar: React.ReactNode;
  renderedHeader: React.ReactNode;
  onStepChange?: (stepIndex: number) => void;
  currentOrientation: FormOrientation;
  currentDensity: FormDensity;
  effectiveColumns: 1 | 2;
  showRequiredIndicator?: boolean;
}) {
  if (currentView === "plain") {
    return (
      <PlainView
        fieldsets={normalizedFieldsets}
        inlines={propInlines}
        form={form}
        orientation={currentOrientation}
        density={currentDensity}
        columns={effectiveColumns}
        showRequiredIndicator={showRequiredIndicator}
      />
    );
  }
  if (currentView === "wizard") {
    return (
      <WizardView
        steps={normalizedSteps}
        form={form}
        header={renderedHeader}
        onStepChange={onStepChange}
        orientation={currentOrientation}
        density={currentDensity}
        columns={effectiveColumns}
      />
    );
  }
  if (currentView === "tabs") {
    return (
      <TabsView
        fieldsets={normalizedFieldsets}
        inlines={propInlines}
        form={form}
        header={renderedHeader}
        orientation={currentOrientation}
        density={currentDensity}
        columns={effectiveColumns}
      />
    );
  }
  if (currentView === "drawer") {
    return (
      <DrawerView
        fieldsets={normalizedFieldsets}
        inlines={propInlines}
        form={form}
        header={renderedHeader}
        orientation={currentOrientation}
        density={currentDensity}
        columns={effectiveColumns}
      />
    );
  }
  return (
    <MasterView
      fieldsets={normalizedFieldsets}
      sidebarFieldsets={normalizedSidebarFieldsets}
      inlines={propInlines}
      form={form}
      sidebar={sidebar}
      header={renderedHeader}
      orientation={currentOrientation}
      density={currentDensity}
      columns={effectiveColumns}
    />
  );
}

function normalizeFormStructure<TValues extends FieldValues>({
  propSteps,
  propFieldsets,
  propSections,
  propFields,
  propSidebarFieldsets,
  propInlines,
  compiled,
  effectiveColumns,
  isPlain,
}: {
  propSteps?: FormStepConfig<TValues>[];
  propFieldsets?: FormFieldset<TValues>[];
  propSections?: FormFieldset<TValues>[];
  propFields?: any[];
  propSidebarFieldsets?: FormFieldset<TValues>[];
  propInlines?: any;
  compiled: ReturnType<typeof compileFormDefinition> | null;
  effectiveColumns: 1 | 2;
  isPlain?: boolean;
}) {
  let fieldsets: FormFieldset<TValues>[] = [];
  let steps: FormStepConfig<TValues>[] = [];

  const sourceSteps =
    propSteps && propSteps.length > 0 ? propSteps : compiled?.steps;
  const sourceFieldsets =
    propFieldsets ||
    propSections ||
    (compiled?.fieldsets as FormFieldset<TValues>[] | undefined);
  const inlines = propInlines ?? compiled?.inlines;

  if (sourceSteps && sourceSteps.length > 0) {
    steps = sourceSteps as FormStepConfig<TValues>[];
    fieldsets = steps.flatMap((s) => s.fieldsets);
  } else if (sourceFieldsets && sourceFieldsets.length > 0) {
    fieldsets = sourceFieldsets as FormFieldset<TValues>[];
    steps = fieldsets.map((fs) => ({
      id: fs.id,
      label: fs.title || fs.id,
      description: fs.description,
      icon: fs.icon,
      visibleWhen: fs.visibleWhen,
      fieldsets: [fs],
      inlines,
    }));
  } else if (propFields && propFields.length > 0) {
    const defaultFieldset: FormFieldset<TValues> = {
      id: "general",
      ...(isPlain ? {} : { title: "General Information" }),
      columns: effectiveColumns,
      fields: propFields,
    };
    fieldsets = [defaultFieldset];
    steps = [
      {
        id: "general",
        label: "General",
        fieldsets: [defaultFieldset],
        inlines,
      },
    ];
  }

  const sidebarFieldsets = (propSidebarFieldsets ||
    compiled?.sidebarFieldsets ||
    []) as FormFieldset<TValues>[];
  const allFields = [
    ...extractFieldsList(fieldsets, steps),
    ...extractFieldsList(sidebarFieldsets, []),
  ];

  return {
    normalizedFieldsets: fieldsets,
    normalizedSidebarFieldsets: sidebarFieldsets,
    normalizedSteps: steps,
    normalizedInlines: inlines,
    allFields,
  };
}

function buildDynamicResolver<TValues extends FieldValues>({
  propSchema,
  allFields,
  normalizedFieldsets,
  normalizedSidebarFieldsets,
  normalizedSteps,
}: {
  propSchema?: z.ZodTypeAny;
  allFields: any[];
  normalizedFieldsets: FormFieldset<TValues>[];
  normalizedSidebarFieldsets: FormFieldset<TValues>[];
  normalizedSteps: FormStepConfig<TValues>[];
}): Resolver<TValues> {
  return async (values, context, options) => {
    const visibleSubmittable = getVisibleSubmittableFields(
      normalizedFieldsets,
      normalizedSidebarFieldsets,
      normalizedSteps,
      values,
    );

    if (!propSchema) {
      const activeSchema = compileFieldsToZodSchema(visibleSubmittable);
      return zodResolver(activeSchema)(values, context, options);
    }

    const result = await zodResolver(propSchema)(values, context, options);
    if (!result.errors || Object.keys(result.errors).length === 0) {
      return result;
    }

    const managedNames = new Set(allFields.map((f) => String(f.name)));
    const allowedNames = new Set(visibleSubmittable.map((f) => String(f.name)));
    const computedNames = new Set(
      allFields.filter(isComputedField).map((f) => String(f.name)),
    );
    const filteredErrors: Record<string, any> = {};
    for (const [key, err] of Object.entries(result.errors)) {
      if (computedNames.has(key)) continue;
      if (managedNames.has(key) && !allowedNames.has(key)) continue;
      filteredErrors[key] = err;
    }
    return Object.keys(filteredErrors).length === 0
      ? { values, errors: {} }
      : { values: {}, errors: filteredErrors as any };
  };
}

function applyServerFormErrors(err: unknown, form: any) {
  if (err && typeof err === "object") {
    const errObj = err as {
      fieldErrors?: Record<string, string>;
      errors?: Record<string, string>;
    };
    const fieldErrors = errObj.fieldErrors ?? errObj.errors;
    if (fieldErrors && typeof fieldErrors === "object") {
      for (const [key, msg] of Object.entries(fieldErrors)) {
        if (typeof msg === "string" && msg) {
          form.setError(key, { type: "server", message: msg });
        }
      }
    }
  }
  const message =
    err instanceof Error && err.message
      ? err.message
      : "Submission failed. Please check your inputs and try again.";
  form.setError("root.serverError", { type: "server", message });
  toast.error(message, { id: `form-error:${message}` });
}

function useFormEngineHandle<TValues extends FieldValues>(
  formRef: FormEngineProps<any, TValues>["formRef"],
  form: any,
  handleSubmit: any,
  onSubmitValues: (values: TValues) => Promise<void>,
) {
  const submitRef = useRef(onSubmitValues);
  useEffect(() => {
    submitRef.current = onSubmitValues;
  }, [onSubmitValues]);

  useImperativeHandle(
    formRef,
    () => ({
      submit: () => {
        void handleSubmit((values: TValues) => submitRef.current(values))();
      },
      reset: (values) => {
        form.reset(values);
      },
      form,
    }),
    [form, handleSubmit],
  );
}

function useFormModeState({
  propView,
  onViewChange,
  propOrientation,
  onOrientationChange,
  propLayout,
  propDensity,
  definitionLayout,
  onDensityChange,
}: {
  propView?: FormViewMode;
  onViewChange?: (view: FormViewMode) => void;
  propOrientation?: FormOrientation;
  onOrientationChange?: (orientation: FormOrientation) => void;
  propLayout?: FormDensity;
  propDensity?: FormDensity;
  definitionLayout?: FormDensity;
  onDensityChange?: (density: FormDensity) => void;
}) {
  const [uncontrolledView, setUncontrolledView] = useState<FormViewMode>(
    propView || "master",
  );
  const [uncontrolledOrientation, setUncontrolledOrientation] = useState<
    FormOrientation | undefined
  >(propOrientation);
  const [uncontrolledDensity, setUncontrolledDensity] = useState<FormDensity>(
    propLayout ?? propDensity ?? definitionLayout ?? "relaxed",
  );

  const currentView = propView ?? uncontrolledView;
  const currentDensity = propLayout ?? propDensity ?? uncontrolledDensity;
  const currentOrientation =
    propOrientation ??
    uncontrolledOrientation ??
    (currentDensity === "compact" ? "vertical" : "horizontal");

  const handleViewChange = useCallback(
    (v: FormViewMode) => {
      setUncontrolledView(v);
      onViewChange?.(v);
    },
    [onViewChange],
  );

  const handleOrientationChange = useCallback(
    (o: FormOrientation) => {
      setUncontrolledOrientation(o);
      onOrientationChange?.(o);
    },
    [onOrientationChange],
  );

  const handleDensityChange = useCallback(
    (d: FormDensity) => {
      setUncontrolledDensity(d);
      setUncontrolledOrientation(undefined);
      onDensityChange?.(d);
    },
    [onDensityChange],
  );

  return {
    currentView,
    currentOrientation,
    currentDensity,
    handleViewChange,
    handleOrientationChange,
    handleDensityChange,
  };
}

async function submitFormValues<TValues extends FieldValues>({
  values,
  form,
  normalizedFieldsets,
  normalizedSidebarFieldsets,
  normalizedSteps,
  allFields,
  encryptOnSubmit,
  encryptionProvider,
  onSubmit,
  onDirtyChange,
}: {
  values: TValues;
  form: any;
  normalizedFieldsets: FormFieldset<TValues>[];
  normalizedSidebarFieldsets: FormFieldset<TValues>[];
  normalizedSteps: FormStepConfig<TValues>[];
  allFields: any[];
  encryptOnSubmit: boolean;
  encryptionProvider: FormEngineProps<any, TValues>["encryptionProvider"];
  onSubmit: FormEngineProps<any, TValues>["onSubmit"];
  onDirtyChange?: (dirty: boolean) => void;
}) {
  form.clearErrors("root");
  const visibleSubmittable = getVisibleSubmittableFields(
    normalizedFieldsets,
    normalizedSidebarFieldsets,
    normalizedSteps,
    values,
  );
  const cleanValues = stripHiddenAndComputedValues(
    values,
    allFields,
    visibleSubmittable,
  );

  let encryptedPayload: string | undefined;
  if (encryptOnSubmit && encryptionProvider) {
    try {
      encryptedPayload = await encryptionProvider.encrypt(cleanValues);
    } catch (err) {
      console.error("Form encryption error:", err);
    }
  }

  const formData = toMultipartFormData(cleanValues, encryptedPayload);
  const result: FormSubmitResult<TValues> = {
    data: cleanValues,
    encryptedPayload,
    formData,
    encryptionProvider: encryptionProvider?.name,
  };

  try {
    await onSubmit(result);
    onDirtyChange?.(false);
  } catch (err) {
    applyServerFormErrors(err, form);
  }
}

function buildRenderedFormHeader({
  resolvedHeader,
  showViewSwitcher,
  showOrientationSwitcher,
  showDensitySwitcher,
  currentView,
  currentOrientation,
  currentDensity,
  onViewChange,
  onOrientationChange,
  onDensityChange,
}: {
  resolvedHeader: React.ReactNode;
  showViewSwitcher: boolean;
  showOrientationSwitcher: boolean;
  showDensitySwitcher: boolean;
  currentView: FormViewMode;
  currentOrientation: FormOrientation;
  currentDensity: FormDensity;
  onViewChange: (view: FormViewMode) => void;
  onOrientationChange: (orientation: FormOrientation) => void;
  onDensityChange: (density: FormDensity) => void;
}) {
  const hasControls =
    showViewSwitcher || showOrientationSwitcher || showDensitySwitcher;
  if (!hasControls) {
    return resolvedHeader ?? null;
  }

  return (
    <div className="shrink-0 flex flex-wrap items-center justify-between border-b border-border bg-card px-3 py-1.5 gap-2 font-sans">
      <div className="flex-1 min-w-0">{resolvedHeader}</div>
      <FormToolbarControls
        currentView={currentView}
        onViewChange={onViewChange}
        showViewSwitcher={showViewSwitcher}
        currentOrientation={currentOrientation}
        onOrientationChange={onOrientationChange}
        showOrientationSwitcher={showOrientationSwitcher}
        currentDensity={currentDensity}
        onDensityChange={onDensityChange}
        showDensitySwitcher={showDensitySwitcher}
      />
    </div>
  );
}

function useFormEngineController<
  T extends z.ZodTypeAny = z.ZodTypeAny,
  TValues extends FieldValues = z.infer<T> & FieldValues,
>({
  schema: propSchema,
  definition,
  fieldsets: propFieldsets,
  sidebarFieldsets: propSidebarFieldsets,
  inlines: propInlines,
  sections: propSections,
  fields: propFields,
  steps: propSteps,
  defaultValues: propDefaultValues,
  columns: propColumns,
  view: propView,
  onViewChange,
  orientation: propOrientation,
  onOrientationChange,
  layout: propLayout,
  density: propDensity,
  onDensityChange,
  syncWithUrl: propSyncWithUrl,
  urlSyncDebounceMs = 250,
  urlPrefix = "f_",
  encryptionProvider = defaultEncryptionProvider,
  encryptOnSubmit = true,
  onSubmit,
  onDirtyChange,
  formRef,
  header,
  footer,
  showViewSwitcher = false,
  showOrientationSwitcher = false,
  showDensitySwitcher = false,
}: FormEngineProps<T, TValues>) {
  const compiled = useMemo(
    () => (definition ? compileFormDefinition(definition, propSchema) : null),
    [definition, propSchema],
  );

  const {
    currentView,
    currentOrientation,
    currentDensity,
    handleViewChange,
    handleOrientationChange,
    handleDensityChange,
  } = useFormModeState({
    propView,
    onViewChange,
    propOrientation,
    onOrientationChange,
    propLayout,
    propDensity,
    definitionLayout: definition?.layout,
    onDensityChange,
  });

  const syncWithUrl = propSyncWithUrl ?? currentView !== "plain";
  const effectiveColumns: 1 | 2 = propColumns ?? definition?.columns ?? 1;

  const {
    normalizedFieldsets,
    normalizedSidebarFieldsets,
    normalizedSteps,
    normalizedInlines,
    allFields,
  } = useMemo(
    () =>
      normalizeFormStructure<TValues>({
        propSteps,
        propFieldsets,
        propSections: propSections as FormFieldset<TValues>[] | undefined,
        propFields,
        propSidebarFieldsets,
        propInlines,
        compiled,
        effectiveColumns,
        isPlain: currentView === "plain",
      }),
    [
      propFieldsets,
      propSidebarFieldsets,
      propSections,
      propFields,
      propSteps,
      propInlines,
      compiled,
      effectiveColumns,
      currentView,
    ],
  );

  const mergedDefaultValues = useMemo(() => {
    if (!compiled && !propDefaultValues) return undefined;
    return {
      ...(compiled?.defaultValues || {}),
      ...(propDefaultValues || {}),
    } as DefaultValues<TValues>;
  }, [compiled, propDefaultValues]);

  const initialValues = useRehydratedDefaults(
    mergedDefaultValues,
    allFields,
    syncWithUrl,
    urlPrefix,
  );

  const dynamicResolver = useMemo(
    () =>
      buildDynamicResolver<TValues>({
        propSchema,
        allFields,
        normalizedFieldsets,
        normalizedSidebarFieldsets,
        normalizedSteps,
      }),
    [
      propSchema,
      allFields,
      normalizedFieldsets,
      normalizedSidebarFieldsets,
      normalizedSteps,
    ],
  );

  const form = useForm<TValues>({
    resolver: dynamicResolver,
    defaultValues: initialValues as DefaultValues<TValues>,
    mode: "onBlur",
  });

  const { handleSubmit } = form;

  useEffect(() => {
    if (!onDirtyChange) return;
    const subscription = form.watch((_values, { type }) => {
      if (type === "change") {
        onDirtyChange(true);
      }
    });
    return () => subscription.unsubscribe();
  }, [form, onDirtyChange]);

  useFormUrlSync(form, allFields, syncWithUrl, urlSyncDebounceMs, urlPrefix);

  const handleFormSubmit = (values: TValues) =>
    submitFormValues({
      values,
      form,
      normalizedFieldsets,
      normalizedSidebarFieldsets,
      normalizedSteps,
      allFields,
      encryptOnSubmit,
      encryptionProvider,
      onSubmit,
      onDirtyChange,
    });

  useFormEngineHandle(formRef, form, handleSubmit, handleFormSubmit);

  const resolvedHeader =
    typeof header === "function"
      ? header({ form, isSubmitting: form.formState.isSubmitting })
      : header;

  const resolvedFooter =
    typeof footer === "function"
      ? footer({ form, isSubmitting: form.formState.isSubmitting })
      : footer;

  const renderedHeader = buildRenderedFormHeader({
    resolvedHeader,
    showViewSwitcher,
    showOrientationSwitcher,
    showDensitySwitcher,
    currentView,
    currentOrientation,
    currentDensity,
    onViewChange: handleViewChange,
    onOrientationChange: handleOrientationChange,
    onDensityChange: handleDensityChange,
  });

  return {
    form,
    handleSubmit,
    handleFormSubmit,
    currentView,
    currentOrientation,
    currentDensity,
    effectiveColumns,
    normalizedSteps,
    normalizedFieldsets,
    normalizedSidebarFieldsets,
    normalizedInlines,
    renderedHeader,
    resolvedFooter,
  };
}

export function FormEngine<
  T extends z.ZodTypeAny = z.ZodTypeAny,
  TValues extends FieldValues = z.infer<T> & FieldValues,
>(props: FormEngineProps<T, TValues>) {
  const {
    id,
    className,
    sidebar,
    onStepChange,
    showRequiredIndicator = true,
  } = props;
  const {
    form,
    handleSubmit,
    handleFormSubmit,
    currentView,
    currentOrientation,
    currentDensity,
    effectiveColumns,
    normalizedSteps,
    normalizedFieldsets,
    normalizedSidebarFieldsets,
    normalizedInlines,
    renderedHeader,
    resolvedFooter,
  } = useFormEngineController(props);

  const isPlain = currentView === "plain";

  return (
    <form
      id={id}
      onSubmit={handleSubmit(handleFormSubmit)}
      className={cn(
        isPlain
          ? "w-full flex flex-col gap-6"
          : "h-full w-full flex flex-col min-h-0",
        className,
      )}
    >
      {isPlain && renderedHeader}
      <FormViewBody
        currentView={currentView}
        normalizedSteps={normalizedSteps}
        normalizedFieldsets={normalizedFieldsets}
        normalizedSidebarFieldsets={normalizedSidebarFieldsets}
        propInlines={normalizedInlines}
        form={form}
        sidebar={sidebar}
        renderedHeader={renderedHeader}
        onStepChange={onStepChange as ((stepIndex: number) => void) | undefined}
        currentOrientation={currentOrientation}
        currentDensity={currentDensity}
        effectiveColumns={effectiveColumns}
        showRequiredIndicator={showRequiredIndicator}
      />
      {resolvedFooter}
    </form>
  );
}
