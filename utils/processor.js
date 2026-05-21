const { pricelistData } = require("../config/config");

// Function to select videoprocessor based on total outputs
function selectVideowallProcessor(category, totalOutputs) {
  const processors = pricelistData.accessories_videowall.filter(item => item.category === category);

  // Find the first processor that has enough outputs
  return processors.find(p => p.output !== undefined && p.output >= totalOutputs) || null;
}

module.exports = {
  selectVideowallProcessor,
};
