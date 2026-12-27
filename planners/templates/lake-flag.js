// DS-REQ-015. Included in each Colorado lake's site definition. A stand-alone
// guest guide and a speaker use the same values, even with a cached reader.
function lakeFlag(metric, restriction) {
  const radius = metric ? '30.48 metres' : '100 feet';
  const range = metric ? '91.44 metres' : '100 yards';
  return [
    'Watch for boats and fishing line. Mark the descent point with a red flag with a white diagonal stripe.',
    'The flag must be identifiable from at least ' + range + ' away.',
    'As divers we stay within ' + radius + ' of the flag.',
    'Stay at least ' + radius + ' away from dam outlet structures. ' + restriction,
  ];
}
