exports.parse = (prompt) => {
  const lower = prompt.toLowerCase();
  if (lower.includes('trend revenue') && lower.includes('regional 2')) {
    return { intent: 'trend_revenue', regional: 'REG-2' };
  }
  // Bisa dikembangkan untuk intent/filter lain
  return { intent: 'unknown' };
}; 