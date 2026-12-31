// [CHG-20261231-201] Recurrence engine. Owner: recurrence chat.
// A repeat rule ('Series') holds a schedule and a task template. One occurrence is seriesId + occurrenceDate.
// It is built on request, and saved as an ordinary task once it comes due or is changed.
const recurrenceEngine = (() => {
  const frequencies = ['daily','weekly','monthly'];
  const lastDay = '9999-12-31';
  // Safety limits: occurrences built per rule in one call, and how far back due repeats are saved
  const maxPerRule = 1000;
  const catchUpDays = 366;
  // Fields of one occurrence, which a rule's template never holds
  const occurrenceFields = ['id','revision','virtual','type','date','done','skipped','seriesId','occurrenceDate','activePlan','rainDismissed','repeat'];

  // Damaged rules (say, from an imported file) are ignored, not changed.
  const usable = rule => rule.type === 'Series' && frequencies.includes(rule.frequency) && !!rule.template
    && /^\d{4}-\d\d-\d\d$/.test(rule.start) && !Number.isNaN(Date.parse(rule.start));
  const daysBetween = (from,to) => Math.round((asDate(to) - asDate(from)) / 86400000);
  // A deadline keeps its gap in days from the date it belongs to.
  const shiftDeadline = (deadline,from,to) => deadline ? addDays(to,daysBetween(from,deadline)) : '';
  const freshSteps = steps => (steps ?? []).map(step => ({...step,done:false}));
  const freshPlan = plan => plan ? {...plan,checklist:freshSteps(plan.checklist)} : null;

  // Day `day` of the month `months` after start's, or that month's last day if it is shorter
  function monthDate(start, months, day) {
    const date = asDate(start);
    date.setUTCMonth(date.getUTCMonth() + months + 1,0);
    date.setUTCDate(Math.min(day,date.getUTCDate()));
    return keyOf(date);
  }
  // The rule's first date on or after `from`, counted from start so short months don't shift later ones
  function firstDate(rule, from) {
    const day = from > rule.start ? from : rule.start;
    if (rule.frequency !== 'monthly') {
      const step = rule.frequency === 'weekly' ? 7 : 1;
      return addDays(rule.start,Math.ceil(daysBetween(rule.start,day) / step) * step);
    }
    const start = asDate(rule.start);
    const target = asDate(day);
    const months = (target.getUTCFullYear() - start.getUTCFullYear()) * 12 + target.getUTCMonth() - start.getUTCMonth();
    const wanted = rule.monthDay || start.getUTCDate();
    const date = monthDate(rule.start,months,wanted);
    return date < day ? monthDate(rule.start,months + 1,wanted) : date;
  }
  function* datesFrom(rule, from) {
    // Keys past year 9999 start with '+'.
    for (let date = firstDate(rule,from); /^\d/.test(date) && !(rule.until && date > rule.until);
      date = date < lastDay ? firstDate(rule,addDays(date,1)) : '') yield date;
  }
  function datesBetween(rule, from, to) {
    const dates = [];
    for (const date of datesFrom(rule,from)) {
      if (date > to || dates.length === maxPerRule) break;
      dates.push(date);
    }
    return dates;
  }

  // The task for one date of a rule, with its own fresh progress
  function occurrence(rule, date) {
    const {deadlineDate,checklist,planB} = rule.template;
    return normalise({...rule.template,
      type:'Task',id:`${rule.id}:${date}`,revision:0,virtual:true,date,done:false,skipped:false,
      seriesId:rule.id,occurrenceDate:date,activePlan:'A',rainDismissed:'',
      deadlineDate:shiftDeadline(deadlineDate,rule.start,date),checklist:freshSteps(checklist),planB:freshPlan(planB)});
  }
  const savedKeys = records => new Set(records.filter(item => item.seriesId).map(item => `${item.seriesId}:${item.occurrenceDate}`));
  const isOpen = (rule,date,saved) => !rule.excluded?.includes(date) && !saved.has(`${rule.id}:${date}`);
  const openBetween = (records,saved,from,to) => records.filter(usable).flatMap(rule => datesBetween(rule,from,to)
    .filter(date => isOpen(rule,date,saved)).map(date => occurrence(rule,date)));

  // Unsaved occurrences from one day to another, both included
  const upcoming = (from,to) => openBetween(series,savedKeys(entries),from,to);
  // Each rule's next unsaved occurrence after `day`, so no view has to expand an open-ended range
  function nextAfter(day) {
    const saved = savedKeys(entries);
    return series.filter(usable).flatMap(rule => {
      for (const date of datesFrom(rule,addDays(day,1))) if (isOpen(rule,date,saved)) return [occurrence(rule,date)];
      return [];
    });
  }

  // [CHG-20261231-202] Due repeats become saved tasks, so each has its own completion and checklist
  function dueRecords(records) {
    const now = today();
    return openBetween(records,savedKeys(records),addDays(now,-catchUpDays),now).map(({virtual,...record}) => record);
  }
  async function catchUp() {
    if (!dueRecords([...series,...entries]).length) return;
    const result = await changeEntries(records => {
      const due = dueRecords(records);
      // Another tab may have saved them first. 'conflict' cancels the write.
      if (!due.length) return 'conflict';
      records.push(...due);
    });
    if (result === 'saved') render();
    if (result === 'failed') el('agendaError').textContent = saveFailed;
  }

  // [CHG-20261231-203] "This and future ones" splits a rule. The parts share a group and are ordered by cut.
  const groupOf = rule => rule.group || rule.id;
  const cutOf = rule => rule.cut || '';
  const laterParts = (records,rule) => records.filter(item => usable(item) && groupOf(item) === groupOf(rule) && cutOf(item) > cutOf(rule))
    .sort((a,b) => cutOf(a).localeCompare(cutOf(b)));
  // The rule an entry still repeats under, if any
  const ruleOf = entry => series.find(rule => usable(rule) && rule.id === entry.seriesId
    && !(rule.until && entry.occurrenceDate > rule.until));
  // The repeat in force from this entry on, for the editor's form
  function repeatOf(entry) {
    const rule = entry?.type === 'Task' ? ruleOf(entry) : null;
    if (!rule) return null;
    const {frequency,until} = laterParts(series,rule).at(-1) ?? rule;
    return {frequency,until:until || ''};
  }

  // Equal whatever the key order
  const same = (a,b) => a === b || (!!a && !!b && typeof a === 'object' && typeof b === 'object'
    && Object.keys({...a,...b}).every(key => same(a[key],b[key])));
  // The same rule as changeEntry: a timed task keeps the city it was planned in.
  const withLocation = task => task.type === 'Task' && (task.time || task.deadlineDate || task.outdoor) && !task.location
    ? {...task,location:{name:city.name,latitude:city.latitude,longitude:city.longitude,timezone:city.timezone}} : task;
  // The record to save for a new or edited task
  function recordOf(original, fields) {
    const {virtual,...record} = withLocation(normalise(fields));
    return {...record,id:original?.id ?? crypto.randomUUID(),revision:(original?.revision ?? 0) + 1};
  }
  function templateOf(task) {
    const kept = Object.fromEntries(Object.entries(task).filter(([key]) => !occurrenceFields.includes(key)));
    return {...kept,checklist:freshSteps(task.checklist),planB:freshPlan(task.planB)};
  }
  const keepDone = (steps,old) => steps.map(step => ({...step,done:!!old?.find(item => item.id === step.id)?.done}));
  // A task or template with an edit's changes, keeping its checklist progress
  function patched(target, changes) {
    const result = {...target,...changes};
    if (changes.checklist) result.checklist = keepDone(changes.checklist,target.checklist);
    if (changes.planB) result.planB = {...changes.planB,checklist:keepDone(changes.planB.checklist,target.planB?.checklist)};
    return result;
  }

  // Replaces the record with the same ID, or adds it
  function put(records, record) {
    const index = records.findIndex(item => item.id === record.id);
    if (index < 0) records.push(record);
    else records[index] = record;
  }
  function removeWhere(records, test) {
    for (let index = records.length - 1; index >= 0; index--) if (test(records[index])) records.splice(index,1);
  }
  // The rule behind an occurrence, or null if either was changed in another tab
  function ruleFor(records, original) {
    const rule = records.find(item => usable(item) && item.id === original.seriesId);
    if (!rule) return null;
    const record = records.find(item => item.id === original.id);
    const unchanged = record ? record.revision === original.revision
      : original.virtual && repeatOpen(records,original) && same(occurrence(rule,original.occurrenceDate),original);
    return unchanged ? rule : null;
  }
  function endBefore(rule, day) {
    const until = addDays(day,-1);
    if (rule.until && rule.until <= until) return;
    rule.until = until;
    rule.revision++;
  }
  // Ends a later part entirely and takes it out of its group
  function retire(rule) {
    endBefore(rule,rule.start);
    rule.group = rule.id;
    delete rule.cut;
  }
  // Removes rules that ended before they began and that no entry refers to
  const tidy = records => removeWhere(records,rule => usable(rule) && !!rule.until && rule.until < rule.start
    && !records.some(item => item.seriesId === rule.id));
  // Stops a repeat from `cut` on. Later occurrences are removed, except completed ones.
  function endFrom(records, rule, cut) {
    const later = laterParts(records,rule);
    removeWhere(records,item => !item.done && (later.some(part => part.id === item.seriesId)
      || item.seriesId === rule.id && item.occurrenceDate >= cut));
    endBefore(rule,cut);
    later.forEach(retire);
  }
  // "This and future ones": the rule ends before this occurrence and a new part carries on from it
  function takeOver(records, rule, original, record, newRepeat) {
    const previous = normalise(original);
    const cut = original.occurrenceDate;
    const moved = record.date !== original.date;
    const start = moved ? record.date : cut;
    const later = laterParts(records,rule);
    // A new schedule replaces the later parts. Otherwise they stay and receive the edit.
    const rescheduled = moved || !!newRepeat;
    const base = rescheduled ? later.at(-1) ?? rule : rule;
    const {frequency,until} = newRepeat ?? base;
    const before = templateOf(previous);
    const changes = Object.fromEntries(Object.entries(templateOf(record))
      .filter(([key,value]) => key !== 'deadlineDate' && !same(value,before[key])));
    const deadlineEdited = record.deadlineDate !== previous.deadlineDate;
    const update = (target,from,to) => ({...patched(target,changes),deadlineDate:deadlineEdited
      ? shiftDeadline(record.deadlineDate,record.date,to) : shiftDeadline(target.deadlineDate,from,to)});
    const part = {id:crypto.randomUUID(),revision:1,type:'Series',frequency,start,until:until || '',
      group:groupOf(rule),cut,template:update(base.template,base.start,start)};
    // A monthly repeat split in a short month keeps its usual day.
    const usualDay = !moved && frequency === 'monthly' && rule.frequency === 'monthly'
      ? rule.monthDay || asDate(rule.start).getUTCDate() : 0;
    if (usualDay > asDate(start).getUTCDate()) part.monthDay = usualDay;
    const replaced = rescheduled ? [rule,...later] : [rule];
    // Deleted days stay deleted, and days the old rule already covered are not repeated.
    part.excluded = [...replaced.flatMap(item => item.excluded ?? []).filter(date => date >= cut),
      ...datesBetween(part,addDays(start,1),addDays(cut,-1))];
    const fits = date => date > start && !part.excluded.includes(date) && datesBetween(part,date,date).length > 0;
    const isLater = item => item.id !== original.id && replaced.some(old => old.id === item.seriesId)
      && (item.seriesId !== rule.id || item.occurrenceDate > cut);
    // Completed occurrences are history, so they keep their content.
    const edited = item => ({...item.done ? item : update(item,item.date,item.date),revision:item.revision + 1});
    for (const item of records.filter(isLater)) {
      if (fits(item.occurrenceDate)) put(records,{...edited(item),seriesId:part.id});
      else if (!item.done) removeWhere(records,other => other === item);
    }
    if (rescheduled) later.forEach(retire);
    else for (const next of later) {
      Object.assign(next,{template:update(next.template,next.start,next.start),revision:next.revision + 1});
      for (const item of records.filter(entry => entry.seriesId === next.id && !entry.done)) put(records,edited(item));
    }
    endBefore(rule,cut);
    put(records,{...record,seriesId:part.id,occurrenceDate:start});
    records.push(part);
    tidy(records);
  }

  // Saves a change to a repeat, then any dates it has made due
  async function saveRepeat(mutate) {
    const result = await changeEntries(mutate);
    if (result === 'saved') await catchUp();
    return result;
  }
  const startRepeat = (original,fields,repeat) => saveRepeat(records => {
    if (original && records.find(item => item.id === original.id)?.revision !== original.revision) return 'conflict';
    const record = recordOf(original,fields);
    const rule = {id:crypto.randomUUID(),revision:1,type:'Series',...repeat,start:record.date,excluded:[],template:templateOf(record)};
    put(records,{...record,seriesId:rule.id,occurrenceDate:record.date});
    records.push(rule);
  });
  const saveOne = (original,fields) => changeEntries(records => {
    if (!ruleFor(records,original)) return 'conflict';
    const {seriesId,occurrenceDate} = original;
    put(records,{...recordOf(original,fields),seriesId,occurrenceDate});
  });
  // newRepeat: undefined keeps the schedule, null stops repeating
  const saveFuture = (original,fields,newRepeat) => saveRepeat(records => {
    const rule = ruleFor(records,original);
    if (!rule) return 'conflict';
    const record = recordOf(original,fields);
    if (record.type === 'Task' && newRepeat !== null) return takeOver(records,rule,original,record,newRepeat);
    endFrom(records,rule,original.occurrenceDate);
    put(records,{...record,seriesId:'',occurrenceDate:''});
    tidy(records);
  });
  async function deleteOccurrence(original) {
    const choice = original.type === 'Task'
      ? await ask('Delete repeating task','Which tasks should be deleted? Completed later ones are kept.') : 'one';
    if (!choice) return cancelled('#remove');
    return changeEntries(records => {
      const rule = ruleFor(records,original);
      if (!rule) return 'conflict';
      if (choice === 'future') endFrom(records,rule,original.occurrenceDate);
      else {
        rule.excluded = [...new Set([...rule.excluded ?? [],original.occurrenceDate])];
        rule.revision++;
      }
      removeWhere(records,item => item.id === original.id);
      tidy(records);
    });
  }
  // The editor saves a draft, or deletes with null. Resolves 'saved', 'conflict', 'failed' or 'cancelled'.
  async function commit(original, draft) {
    const rule = original && ruleOf(original);
    if (!draft) return rule ? deleteOccurrence(original) : changeEntry(original,null);
    const {repeat,...fields} = draft;
    // undefined: the form sent nothing, so it is unchanged. null: it doesn't repeat.
    const wanted = repeat === undefined ? undefined
      : frequencies.includes(repeat?.frequency) ? {frequency:repeat.frequency,until:repeat.until || ''} : null;
    if (!rule) return wanted && fields.type === 'Task' ? startRepeat(original,fields,wanted) : changeEntry(original,fields);
    const current = repeatOf(original);
    // A note in an occurrence's place has no repeat of its own.
    if (!current) return saveOne(original,fields);
    const repeatEdited = fields.type === 'Task' && wanted !== undefined && !same(wanted,current);
    const choice = await ask('Edit repeating task',repeatEdited
      ? 'Changing how it repeats applies to this and future ones.' : 'Which tasks should this change apply to?',repeatEdited);
    if (!choice) return cancelled('#saveButton');
    return choice === 'one' ? saveOne(original,fields) : saveFuture(original,fields,repeatEdited ? wanted : undefined);
  }

  // The editor form is inert while it saves, so focus returns once it can be used again.
  function cancelled(button) {
    setTimeout(() => document.querySelector(`#editor[open] ${button}`)?.focus());
    return 'cancelled';
  }
  // [CHG-20261231-204] Resolves 'one', 'future', or '' if cancelled
  function ask(title, message, futureOnly) {
    const dialog = document.createElement('dialog');
    dialog.setAttribute('aria-labelledby','repeatTitle');
    dialog.innerHTML = `<form method='dialog'><h2 id='repeatTitle'>${title}</h2><p>${message}</p><div class='actions'>${futureOnly ? '' : `<button value='one'>This one only</button>`}<button value='future' class='primary'>This and future ones</button><button value=''>Cancel</button></div></form>`;
    dialog.querySelector('p').style.cssText = 'margin-top:12px;line-height:1.45';
    // Stacked, so the labels fit on a phone
    dialog.querySelector('.actions').style.cssText = 'flex-direction:column;align-items:stretch;gap:8px';
    for (const button of dialog.querySelectorAll('button')) button.style.cssText = 'margin:0;border:1px solid var(--line)';
    document.body.append(dialog);
    return new Promise(resolve => {
      dialog.onclose = () => {
        dialog.remove();
        resolve(dialog.returnValue);
      };
      dialog.showModal();
    });
  }

  return {upcoming,nextAfter,commit,repeatOf,catchUp};
})();
