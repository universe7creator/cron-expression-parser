module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const event = req.body?.meta?.event_name;
  
  if (event === 'order_created' || event === 'subscription_created') {
    console.log('License activated:', req.body?.data?.id);
    return res.json({ success: true, license_activated: true });
  }

  res.json({ success: true, event_received: event });
};
