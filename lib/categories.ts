import {
  listCategoryRules,
  updateTransactionCategory,
  upsertCategoryRule,
  type CategoryRule,
} from "@/lib/ledger";

/**
 * Removes card-like or account-like digit sequences (8+ digits with optional
 * spaces/dashes) before a description is matched or stored as a rule.
 */
export function stripSensitiveDigits(text: string): string {
  return text.replace(/\b(?:\d[ -]?){8,}\b/g, "");
}

/**
 * Normalizes a transaction description into a stable lookup key for rules.
 */
export function normalizeRulePattern(description: string): string {
  return stripSensitiveDigits(description)
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Finds a learned category for a description from saved rules, or null if unseen.
 */
export function applyCategoryRule(description: string): string | null {
  const pattern = normalizeRulePattern(description);
  if (!pattern) {
    return null;
  }

  const rules = listCategoryRules();
  const match = rules.find((rule) => rule.pattern.toLowerCase() === pattern);
  return match ? match.categoryName : null;
}

/**
 * Saves or updates a category rule for a cleaned description.
 */
export function learnCategoryRule(
  description: string,
  categoryName: string,
): CategoryRule | null {
  const pattern = normalizeRulePattern(description);
  const trimmedCategory = categoryName.trim();

  if (!pattern || !trimmedCategory) {
    return null;
  }

  return upsertCategoryRule(pattern, trimmedCategory);
}

/**
 * Updates an expense transaction's category and remembers that correction as a rule.
 */
export function correctExpenseCategory(
  transactionId: number,
  newCategory: string,
): CategoryRule | null {
  const trimmedCategory = newCategory.trim();
  if (!trimmedCategory) {
    throw new Error("Enter a category name.");
  }

  const updated = updateTransactionCategory(transactionId, trimmedCategory);
  if (!updated) {
    throw new Error("Expense not found.");
  }

  return learnCategoryRule(updated.description, trimmedCategory);
}
