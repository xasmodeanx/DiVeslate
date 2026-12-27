// DS-REQ-002/003. Validate the same normalized data before packaging and after local unlock.
function checkWorkspace(data, readers) {
  'use strict';
  if (data?.format !== 'diveslate-vault-1' || Object.keys(data).length < 2)
    throw Error('Unsupported workspace');
  const fields = readers || {
    history: DiveHistory.validate,
    schedule: DiveClasses.validate,
    library: DiveReference.validate,
    decks: DiveLessons.validateDecks,
  };
  for (const [key, section] of Object.entries(data)) {
    if (key === 'format') continue;
    if (!Object.hasOwn(fields, key)) throw Error('Unexpected workspace section');
    fields[key](section);
  }
  return data;
}
if (typeof module !== 'undefined') module.exports = checkWorkspace;
