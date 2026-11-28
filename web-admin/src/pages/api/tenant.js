export default function handler(req, res) {
  res.status(200).json({
    tenants: [
      { id: 'T-001', name: 'Test Shop Alpha', plan: 'TRIAL', branch: 'Main', active: true },
      { id: 'T-002', name: 'Beta Grocery', plan: 'PREMIUM', branch: 'Branch 2', active: true }
    ]
  });
}
