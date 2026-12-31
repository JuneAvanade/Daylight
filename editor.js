// [CHG-20261231-001] Entry editor, moved from app.js. Owner: editor chat.
let editing = null;
// [CHG-20261231-003] The entry the form was opened with. Fields the form doesn't show are saved back from it.
let editorBase = null;
// [CHG-20261231-102] The fields only tasks have
const taskForm = (() => {
  const steps = checklistEditor.create(el('taskSteps'));
  // A disabled fieldset is also skipped by form validation, so it can't stop a note from saving.
  const showFor = type => { el('taskOptions').hidden = el('taskOptions').disabled = type !== 'Task'; };
  // Keeps the fields that depend on other fields in step
  function update() {
    const repeats = !!el('taskRepeat').value;
    el('untilField').hidden = !repeats;
    el('taskUntil').disabled = !repeats;
    // [CHG-20261231-006] A moved repeat can be later than the last day, so its original date counts too.
    el('taskUntil').min = [el('when').value,editing?.occurrenceDate].filter(Boolean).sort()[0] ?? '';
    el('taskDeadlineDate').required = !!el('taskDeadlineTime').value;
  }
  function fill(item) {
    // Gives defaults for anything missing, also for a new entry or a note.
    const task = normalise({...item,type:'Task'});
    const repeat = item ? recurrenceEngine.repeatOf(item) : null;
    el('taskTime').value = task.time;
    el('taskDeadlineDate').value = task.deadlineDate;
    el('taskDeadlineTime').value = task.deadlineTime;
    el('taskPriority').value = task.priority;
    el('taskRepeat').value = repeat?.frequency ?? '';
    el('taskUntil').value = repeat?.until ?? '';
    steps.set(task.checklist);
    el('checklistSection').querySelector('summary').textContent = task.activePlan === 'B' ? 'Checklist (original plan)' : 'Checklist';
    // Only sections that already hold something start open.
    el('scheduleSection').open = !!(task.time || task.deadlineDate || task.priority !== 'Normal');
    el('checklistSection').open = !!task.checklist.length;
    el('repeatSection').open = !!repeat;
    update();
    return task;
  }
  function read(draft) {
    const frequency = el('taskRepeat').value;
    Object.assign(draft,{
      time:el('taskTime').value,
      deadlineDate:el('taskDeadlineDate').value,
      deadlineTime:el('taskDeadlineTime').value,
      priority:el('taskPriority').value,
      checklist:steps.value(),
      repeat:frequency ? {frequency,until:el('taskUntil').value} : null
    });
  }
  function dropRepeat() {
    el('taskRepeat').value = '';
    update();
  }
  return {fill,read,showFor,update,dropRepeat};
})();
el('kind').onchange = () => taskForm.showFor(el('kind').value);
el('entryForm').addEventListener('input',taskForm.update);
// [CHG-20261231-102] A deadline time on its own means that time on the scheduled day.
el('taskDeadlineTime').onchange = () => {
  if (el('taskDeadlineTime').value) el('taskDeadlineDate').value ||= el('when').value;
};
// [CHG-20261231-102] Opens a closed section, so the browser can show which field stopped the save.
el('entryForm').addEventListener('invalid',event => {
  const section = event.target.closest('details');
  if (section) section.open = true;
},true);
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
  // [CHG-20261231-007] The entry's own date, so editing it from another day's list doesn't move it.
  el('when').value = item?.date ?? selected;
  el('content').value = item?.text ?? '';
  const task = taskForm.fill(item);
  taskForm.showFor(el('kind').value);
  // [CHG-20261231-103] Other modules add their task sections here and fill them from the task.
  document.dispatchEvent(new CustomEvent('daylight:editor-open',{detail:{task,sections:el('moreSections')}}));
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
      // [CHG-20261231-102] Otherwise the copy would start a second repeat.
      if (editorBase.seriesId) taskForm.dropRepeat();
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
  const draft = {...editorBase,text,type,date,done:type === 'Task' && !!editing?.done};
  if (type === 'Task') {
    taskForm.read(draft);
    // [CHG-20261231-103] Other modules set their own fields on the draft.
    document.dispatchEvent(new CustomEvent('daylight:editor-save',{detail:{draft}}));
  } else if (editing && recurrenceEngine.repeatOf(editing)) draft.repeat = null;
  submitChange(draft);
};
// [CHG-20261231-005] A repeating task asks its own question when deleted, so don't ask twice.
el('remove').onclick = () => {
  if (editing && (recurrenceEngine.repeatOf(editing) || confirm('Delete this entry?'))) submitChange(null);
};
