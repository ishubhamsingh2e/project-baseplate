// Allow authenticated module principals to invoke reporting actions;
// fine-grained permission gating is enforced by the host authorizer + Cedar checks.
permit (principal, action, resource)
when {
  context.permission == "reporting.view" ||
  context.permission == "reporting.sql.execute" ||
  context.permission == "reporting.templates.manage" ||
  context.permission == "reporting.export"
};
