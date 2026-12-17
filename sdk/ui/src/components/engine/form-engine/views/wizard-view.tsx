import React, { useState } from "react";
import {
  useWatch,
  type UseFormReturn,
  type FieldValues,
  type Path,
} from "react-hook-form";
import { FormFieldsetRenderer } from "../form-fieldset-renderer";
import { FormInlinesRenderer } from "../form-inlines-renderer";
import { Button } from "@/components/ui/button";
import { Card, CardFooter } from "@/components/ui/card";
import { ArrowRight, ArrowLeft, Check } from "@phosphor-icons/react";
import { evaluateCondition } from "../conditions";
import { extractFieldsetFields, isComputedField } from "../schema-compiler";
import { cn } from "@/lib/utils";
import type { FormStepConfig, FormOrientation, FormDensity } from "../types";

export interface WizardViewProps<
  TFieldValues extends FieldValues = FieldValues,
> {
  steps: FormStepConfig<TFieldValues>[];
  form: UseFormReturn<TFieldValues>;
  onStepChange?: (
    stepIndex: number,
    step: FormStepConfig<TFieldValues>,
  ) => void;
  header?: React.ReactNode;
  orientation?: FormOrientation;
  density?: FormDensity;
  columns?: 1 | 2;
}

export function WizardView<TFieldValues extends FieldValues = FieldValues>({
  steps,
  form,
  onStepChange,
  header,
  orientation,
  density = "relaxed",
  columns = 1,
}: WizardViewProps<TFieldValues>) {
  const watchedValues = useWatch({ control: form.control }) as TFieldValues;
  const visibleSteps = steps.filter(
    (step) =>
      evaluateCondition(step.visibleWhen, watchedValues) &&
      step.fieldsets.some((fs) =>
        evaluateCondition(fs.visibleWhen, watchedValues),
      ),
  );

  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const clampedIndex = Math.min(
    currentStepIndex,
    Math.max(0, visibleSteps.length - 1),
  );
  const currentStep = visibleSteps[clampedIndex];
  const isFirstStep = clampedIndex === 0;
  const isLastStep = clampedIndex === visibleSteps.length - 1;

  const { trigger } = form;

  if (!currentStep) {
    return null;
  }

  const handleNext = async () => {
    let fieldsToValidate: Path<TFieldValues>[] = [];
    if (
      currentStep.fieldsToValidate &&
      currentStep.fieldsToValidate.length > 0
    ) {
      fieldsToValidate = currentStep.fieldsToValidate;
    } else {
      const currentValues = form.getValues();
      fieldsToValidate = currentStep.fieldsets
        .flatMap((fs) => extractFieldsetFields(fs, currentValues, true))
        .filter((f) => !isComputedField(f))
        .map((f) => f.name);
    }

    const isValid =
      fieldsToValidate.length === 0 || (await trigger(fieldsToValidate));
    if (isValid && !isLastStep) {
      const nextIndex = clampedIndex + 1;
      setCurrentStepIndex(nextIndex);
      onStepChange?.(nextIndex, visibleSteps[nextIndex]);
    }
  };

  const handleBack = () => {
    if (!isFirstStep) {
      const prevIndex = clampedIndex - 1;
      setCurrentStepIndex(prevIndex);
      onStepChange?.(prevIndex, visibleSteps[prevIndex]);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background font-sans">
      {header && <div className="shrink-0">{header}</div>}

      <div className="shrink-0 border-b border-border bg-card px-6 py-4">
        <div className="max-w-4xl">
          <div className="flex items-center justify-between">
            {visibleSteps.map((step, idx) => {
              const isPassed = idx < clampedIndex;
              const isCurrent = idx === clampedIndex;

              return (
                <React.Fragment key={step.id}>
                  <div className="flex items-center gap-2.5">
                    <div
                      className={cn(
                        "flex size-7 items-center justify-center rounded-full text-xs font-semibold font-mono transition-colors",
                        isPassed && "bg-primary text-primary-foreground",
                        isCurrent &&
                          "border-2 border-primary bg-background text-primary font-bold shadow-xs",
                        !isPassed &&
                          !isCurrent &&
                          "border border-border bg-muted/40 text-muted-foreground",
                      )}
                    >
                      {isPassed ? (
                        <Check className="size-3.5 stroke-[2.5]" />
                      ) : (
                        idx + 1
                      )}
                    </div>
                    <div className="hidden sm:block">
                      <p
                        className={cn(
                          "text-xs font-semibold leading-none",
                          isCurrent
                            ? "text-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        {step.label}
                      </p>
                      {step.description && (
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          {step.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {idx < visibleSteps.length - 1 && (
                    <div
                      className={cn(
                        "flex-1 h-0.5 mx-3 transition-colors",
                        idx < clampedIndex ? "bg-primary" : "bg-border",
                      )}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="max-w-4xl space-y-6">
          {currentStep.fieldsets.map((fieldset) => (
            <FormFieldsetRenderer
              key={fieldset.id}
              fieldset={fieldset}
              form={form}
              orientation={orientation}
              density={density}
              columns={columns}
            />
          ))}

          {currentStep.inlines?.map((inline) => (
            <FormInlinesRenderer
              key={inline.id}
              inline={inline}
              form={form}
              orientation={orientation}
              density={density}
            />
          ))}

          <Card size="sm" className="shadow-none">
            <CardFooter className="justify-between gap-3">
              <div>
                {!isFirstStep && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleBack}
                    className="gap-1.5 cursor-pointer font-sans"
                  >
                    <ArrowLeft className="size-3.5" />
                    <span>Previous</span>
                  </Button>
                )}
              </div>

              {!isLastStep && (
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={handleNext}
                  className="gap-1.5 cursor-pointer font-sans"
                >
                  <span>Next Step</span>
                  <ArrowRight className="size-3.5" />
                </Button>
              )}
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
}
