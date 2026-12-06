/* AI was removed from the current release at the user's request.
 * Keep disabled for all distributed builds unless explicitly requested again.
 */
globalThis.ReadWriteFeatures = Object.freeze({
  aiAssistantEnabled: false,
  // Keep the former category menus out of the shared toolbar's visual UI.
  // Their implementations remain available for legacy regression checks.
  secondaryCategoriesVisible: false,
});
