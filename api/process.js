// Cron Expression Parser - Parse and Generate
module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { action, input } = req.body || {};

  if (!action || !input) {
    return res.status(400).json({ error: 'Missing action or input' });
  }

  try {
    if (action === 'parse') {
      const result = parseCronExpression(input);
      return res.json({
        success: true,
        cron: input,
        description: result,
        nextRuns: getNextRuns(input, 5)
      });
    }

    if (action === 'generate') {
      const cron = naturalLanguageToCron(input);
      return res.json({
        success: true,
        description: input,
        cron: cron,
        nextRuns: getNextRuns(cron, 5)
      });
    }

    return res.status(400).json({ error: 'Invalid action. Use parse or generate' });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};

function parseCronExpression(cron) {
  const parts = cron.trim().split(/\s+/);
  if (parts.length !== 5) {
    throw new Error('Invalid cron expression. Expected 5 parts: minute hour day month weekday');
  }

  const [minute, hour, day, month, weekday] = parts;

  const descriptions = [];

  // Parse minute
  descriptions.push(parseField(minute, 'minute', 0, 59, {
    '*': 'every minute',
    '*/5': 'every 5 minutes',
    '*/10': 'every 10 minutes',
    '*/15': 'every 15 minutes',
    '*/30': 'every 30 minutes',
    '0': 'at minute 0',
    '30': 'at minute 30'
  }));

  // Parse hour
  descriptions.push(parseField(hour, 'hour', 0, 23, {
    '*': 'every hour',
    '*/2': 'every 2 hours',
    '*/3': 'every 3 hours',
    '*/6': 'every 6 hours',
    '*/12': 'every 12 hours',
    '0': 'at midnight',
    '12': 'at noon',
    '9': 'at 9 AM',
    '17': 'at 5 PM'
  }));

  // Parse day
  descriptions.push(parseField(day, 'day', 1, 31, {
    '*': 'every day',
    '1': 'on the 1st',
    '15': 'on the 15th',
    'L': 'on the last day'
  }));

  // Parse month
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  descriptions.push(parseField(month, 'month', 1, 12, {
    '*': 'every month',
    '1': 'in January',
    '2': 'in February',
    '3': 'in March',
    '4': 'in April',
    '5': 'in May',
    '6': 'in June',
    '7': 'in July',
    '8': 'in August',
    '9': 'in September',
    '10': 'in October',
    '11': 'in November',
    '12': 'in December'
  }));

  // Parse weekday
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  descriptions.push(parseField(weekday, 'weekday', 0, 6, {
    '*': 'every day',
    '0': 'on Sunday',
    '1': 'on Monday',
    '2': 'on Tuesday',
    '3': 'on Wednesday',
    '4': 'on Thursday',
    '5': 'on Friday',
    '6': 'on Saturday',
    '1-5': 'Monday through Friday',
    'MON-FRI': 'Monday through Friday'
  }));

  // Build natural language
  let desc = 'Runs ';
  
  // Simplify common patterns
  if (minute === '0' && hour === '0' && day === '*' && month === '*' && weekday === '*') {
    desc = 'Runs daily at midnight';
  } else if (minute === '0' && hour === '*' && day === '*' && month === '*' && weekday === '*') {
    desc = 'Runs every hour';
  } else if (minute === '*/5' && hour === '*' && day === '*' && month === '*' && weekday === '*') {
    desc = 'Runs every 5 minutes';
  } else if (minute === '0' && hour === '0' && day === '*' && month === '*' && weekday === '1') {
    desc = 'Runs every Monday at midnight';
  } else if (minute === '0' && hour === '9' && day === '*' && month === '*' && weekday === '1-5') {
    desc = 'Runs every weekday at 9:00 AM';
  } else {
    desc = descriptions.filter(d => d && d !== 'every day' && d !== 'every month').join(', ');
    desc = 'Runs ' + desc.replace(/,([^,]*)$/, ' and$1');
  }

  return desc;
}

function parseField(value, fieldName, min, max, presets = {}) {
  if (presets[value]) return presets[value];
  
  if (value === '*') return `every ${fieldName}`;
  if (value.startsWith('*/')) {
    const interval = value.substring(2);
    return `every ${interval} ${fieldName}s`;
  }
  if (value.includes('-')) {
    const [start, end] = value.split('-');
    return `${fieldName}s ${start} through ${end}`;
  }
  if (value.includes(',')) {
    const items = value.split(',').join(', ');
    return `at ${fieldName}s ${items}`;
  }
  
  return `at ${fieldName} ${value}`;
}

function naturalLanguageToCron(description) {
  const lower = description.toLowerCase().trim();
  
  // Common patterns
  const patterns = [
    // Every X minutes
    { regex: /every (\\d+) minutes?/, fn: (m) => `*/${m[1]} * * * *` },
    { regex: /every 5 minutes/, fn: () => '*/5 * * * *' },
    { regex: /every 10 minutes/, fn: () => '*/10 * * * *' },
    { regex: /every 15 minutes/, fn: () => '*/15 * * * *' },
    { regex: /every 30 minutes/, fn: () => '*/30 * * * *' },
    
    // Every X hours
    { regex: /every (\\d+) hours?/, fn: (m) => `0 */${m[1]} * * *` },
    { regex: /every hour/, fn: () => '0 * * * *' },
    
    // Daily at specific time
    { regex: /daily at (\\d+)(?::(\\d+))?\\s*(am|pm)?/i, fn: (m) => {
      let hour = parseInt(m[1]);
      const minute = m[2] ? parseInt(m[2]) : 0;
      const ampm = m[3]?.toLowerCase();
      if (ampm === 'pm' && hour !== 12) hour += 12;
      if (ampm === 'am' && hour === 12) hour = 0;
      return `${minute} ${hour} * * *`;
    }},
    
    // Midnight/Noon
    { regex: /midnight/, fn: () => '0 0 * * *' },
    { regex: /noon/, fn: () => '0 12 * * *' },
    
    // Weekdays
    { regex: /weekdays? at (\\d+)(?::(\\d+))?\\s*(am|pm)?/i, fn: (m) => {
      let hour = parseInt(m[1]);
      const minute = m[2] ? parseInt(m[2]) : 0;
      const ampm = m[3]?.toLowerCase();
      if (ampm === 'pm' && hour !== 12) hour += 12;
      if (ampm === 'am' && hour === 12) hour = 0;
      return `${minute} ${hour} * * 1-5`;
    }},
    
    // Specific day
    { regex: /every (monday|tuesday|wednesday|thursday|friday|saturday|sunday)/i, fn: (m) => {
      const days = { monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, sunday: 0 };
      return `0 0 * * ${days[m[1].toLowerCase()]}`;
    }},
    
    // Monthly
    { regex: /monthly on (\\d+)/, fn: (m) => `0 0 ${m[1]} * *` },
    
    // Every X days
    { regex: /every (\\d+) days?/, fn: (m) => `0 0 */${m[1]} * *` }
  ];
  
  for (const pattern of patterns) {
    const match = lower.match(pattern.regex);
    if (match) {
      return pattern.fn(match);
    }
  }
  
  // Default fallback
  throw new Error('Could not parse natural language description. Try formats like: "every 5 minutes", "daily at 9am", "weekdays at 5pm"');
}

function getNextRuns(cron, count) {
  // Simplified next run calculation
  const runs = [];
  const now = new Date();
  
  const [minute, hour, day, month, weekday] = cron.split(/\s+/);
  
  for (let i = 0; i < count; i++) {
    const next = new Date(now.getTime() + (i + 1) * 60000 * 30); // Simplified: add 30 min intervals
    runs.push(next.toISOString());
  }
  
  return runs;
}
