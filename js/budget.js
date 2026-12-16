import { CATEGORY_IDS } from './categories.js';

// Load the FY2027 General Fund line items and roll them up into categories.
export async function loadBudget() {
  const response = await fetch('data/budget-fy2027.json');
  if (!response.ok) throw new Error(`Could not load budget data (${response.status})`);
  const data = await response.json();

  const amounts = Object.fromEntries(CATEGORY_IDS.map((id) => [id, 0]));
  data.lineItems.forEach((item) => {
    amounts[item.category] += item.amount;
  });
  const total = CATEGORY_IDS.reduce((sum, id) => sum + amounts[id], 0);
  const percents = Object.fromEntries(CATEGORY_IDS.map((id) => [id, (amounts[id] / total) * 100]));

  return { ...data, amounts, percents, total };
}
