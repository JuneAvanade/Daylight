// [CHG-20261231-001] Entry editor, moved from app.js. Owner: editor chat.
let editing = null;
// [CHG-20261231-003] The entry the form was opened with. Fields the form doesn't show are saved back from it.
let editorBase = null;
el('quick').onclick = el('add').onclick = () => openEditor();
// [CHG-20261231-04] The control that opened the editor may have been re-rendered while it was open.
el('editor').onclose = () => {
  const focused = document.activeElement;
  // Focus can still be on a now-hidden dialog control when this runs.
  if (focused === document.body || el('editor').contains(focused)) selectedDay().focus({preventScroll:true});
};
function openEditor(item = null) {
  editing = editorBase = item;
  el('entryError').textContent = '';
  el('saveButton').textContent = 'Save entry';
  el('formTitle').textContent = item ? 'Edit entry' : 'Add entry';
  el('remove').hidden = !item;
  el('kind').value = item?.type ?? (tab === 'Note' ? 'Note' : 'Task');
  el('when').value = selected;
  el('content').value = item?.text ?? '';
  el('editor').showModal();
  el('content').focus();
}
async function submitChange(draft) {
  const form = el('entryForm');
  if (form.inert) return;
  form.inert = true;
  // [CHG-20261231-004] Saved through the recurrence module, so it can ask about repeating tasks.
  const result = await recurrenceEngine.commit(editing,draft);
  form.inert = false;
  if (result === 'cancelled') return;
  if (result === 'failed') {
    el('entryError').textContent = saveFailed;
    if (draft) el('saveButton').textContent = 'Retry save';
    return;
  }
  el('agendaError').textContent = '';
  if (result === 'conflict') {
    editing = null;
    // [CHG-20261231-003] A separate copy doesn't belong to the original's repeat.
    if (editorBase) {
      const {seriesId,occurrenceDate,...copy} = editorBase;
      editorBase = copy;
    }
    el('formTitle').textContent = 'Save a copy';
    el('entryError').textContent = conflict + ' Close to see the latest entries, or save this draft separately.';
    el('saveButton').textContent = 'Save as new';
    el('remove').hidden = true;
  } else {
    el('editor').close();
    if (draft) {
      if (tab !== draft.type) tab = 'All';
      selected = draft.date;
    }
  }
  render();
}
el('entryForm').onsubmit = event => {
  event.preventDefault();
  const text = el('content').value.trim();
  if (!text) return el('content').focus();
  const type = el('kind').value;
  const date = el('when').value;
  // [CHG-20261231-003] Keep the fields this form doesn't show
  submitChange({...editorBase,text,type,date,done:type === 'Task' && !!editing?.done});
};
el('remove').onclick = () => {
  if (editing && confirm('Delete this entry?')) submitChange(null);
};
