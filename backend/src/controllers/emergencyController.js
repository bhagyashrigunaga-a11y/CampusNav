const db = require('../config/db');

exports.listHotlines = async (req, res) => {
  try {
    const records = await db.getEmergencyHotlines(true);
    return res.json(records.map(({ id, name, phone, description }) => ({
      id,
      name,
      phone,
      description
    })));
  } catch (error) {
    console.error('List emergency hotlines error:', error);
    return res.status(500).json({ error: 'Failed to load the emergency hotline directory.' });
  }
};
