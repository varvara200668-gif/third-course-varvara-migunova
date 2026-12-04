function isPositiveInteger(x) {
  return Number.isSafeInteger(x) && x > 0;
}

module.exports = { isPositiveInteger };
