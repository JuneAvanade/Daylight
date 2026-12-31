// [CHG-20261231-004] Placeholder. Owner: recurrence chat.
const recurrenceEngine = (() => {
  // Repeats between two days that are not saved yet: tasks with virtual:true and revision 0.
  const upcoming = (from,to) => [];
  // The editor saves a draft, or deletes with null. Resolves 'saved', 'conflict', 'failed' or 'cancelled'.
  const commit = (original,draft) => changeEntry(original,draft);
  // {frequency, until} of a repeating task, or null. The editor uses it to fill in the form.
  const repeatOf = entry => null;
  // Saves repeats that have come due, then calls render(). Writes nothing when none are due.
  const catchUp = () => {};
  return {upcoming,commit,repeatOf,catchUp};
})();
