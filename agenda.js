// [CHG-20261231-001] Agenda list, moved from app.js. Owner: agenda chat.
let tab = 'All';
// [CHG-20261231-004] Completion mark for a calendar day: {className, label}, or null.
const completionMark = items => null;
// [CHG-20261231-04] Focus a task, or the next control available
function focusEntry(id) {
  (el(id) ?? el('entries').querySelector('button'))?.focus({preventScroll:true});
}
function showAgenda() {
  document.querySelectorAll('[data-tab]').forEach(button => {
    button.classList.toggle('active',button.dataset.tab === tab);
    button.setAttribute('aria-pressed',button.dataset.tab === tab);
    button.onclick = () => { tab = button.dataset.tab; showAgenda(); };
  });
  const list = el('entries');
  // [CHG-20261231-04] Note focus before the list is rebuilt
  const hadFocus = list.contains(document.activeElement);
  const focusedId = document.activeElement?.id;
  list.replaceChildren();
  // [CHG-20261231-004] Includes repeats that are not saved yet
  for (const item of entriesOn(selected)) {
    if (tab !== 'All' && tab !== item.type) continue;
    // [CHG-20261231-004] Title of the plan in use
    const {title} = planOf(item);
    const row = document.createElement('div');
    row.className = 'item';
    if (item.type === 'Task') {
      const check = document.createElement('input');
      check.type = 'checkbox';
      // [CHG-20261231-04] ID used to restore focus
      check.id = 'check-' + item.id;
      check.checked = item.done;
      check.setAttribute('aria-label','Complete ' + title);
      check.onchange = async () => {
        const done = check.checked;
        // [CHG-20261231-04] Disabling drops focus, so note it first.
        const wasFocused = document.activeElement === check;
        check.checked = item.done;
        check.disabled = true;
        const result = await changeEntry(item,{...item,done});
        el('agendaError').textContent = result === 'failed' ? saveFailed : result === 'conflict' ? conflict : '';
        render();
        // [CHG-20261231-04] Restore focus to the checkbox
        if (wasFocused && document.activeElement === document.body) focusEntry(check.id);
      };
      row.append(check);
    } else row.innerHTML = icon('note');
    const edit = document.createElement('button');
    // [CHG-20261231-04] ID used to restore focus
    edit.id = 'edit-' + item.id;
    edit.textContent = title;
    edit.title = 'Edit ' + item.type.toLowerCase();
    edit.onclick = () => openEditor(item);
    row.append(edit);
    // [CHG-20261231-004] Lines other modules add under a task
    const details = item.type === 'Task' ? [travelUi.details(item),planBUi.details(item)].filter(Boolean) : [];
    if (details.length) {
      const box = document.createElement('div');
      box.className = 'details';
      box.append(...details);
      row.append(box);
    }
    list.append(row);
  }
  if (!list.children.length) {
    const noun = tab === 'All' ? 'entry' : tab.toLowerCase();
    list.innerHTML = `<div class='empty'><img src='notebook.svg' alt=''><b>${tab === 'All' ? 'Nothing planned yet' : `No ${noun}s yet`}</b><p>${tab === 'All' ? 'Add a task or note for this day.' : `Add a ${noun} for this day.`}</p><button>${icon('plus')}Add ${noun}</button></div>`;
    list.querySelector('button').onclick = () => openEditor();
  }
  // [CHG-20261231-04] Restore focus to the list
  if (hadFocus) focusEntry(focusedId);
}
