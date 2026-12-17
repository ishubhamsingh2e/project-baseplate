// Example module-level data restriction: forbid modifying locked/verified nodes unless global scope
forbid (principal, action, resource)
when {
  context.permission == "docs.node.write" &&
  resource.verified == true &&
  resource.locked == true
};
