module.exports = (req, res) => {
  res.json({
    status: 'healthy',
    service: 'cron-expression-parser',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
};
