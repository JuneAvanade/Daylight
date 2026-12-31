// Reusable checklist editor, for tasks now and Plan B later. A step is {id, text, done}.
const checklistEditor = (() => {
  // [CHG-20261231-101] Returns copies and drops blank steps, so stored steps are never changed.
  function normalize(steps) {
    if (!Array.isArray(steps)) return [];
    return steps.flatMap(step => {
      const text = typeof step?.text === 'string' ? step.text.trim() : '';
      return text ? [{...step, id:step.id || crypto.randomUUID(), text, done:!!step.done}] : [];
    });
  }
  function progress(steps) {
    const list = normalize(steps);
    return {done:list.filter(step => step.done).length, total:list.length};
  }

  // [CHG-20261231-101] Builds the editor inside root. It uses icon() from core.js.
  function create(root, {label = 'Checklist', steps} = {}) {
    root.classList.add('checklist');
    root.setAttribute('role','group');
    root.setAttribute('aria-label',label);
    root.innerHTML = `<p class='count' aria-live='polite'></p><ol></ol><div class='new-step'><input maxlength='200' placeholder='Add a step' aria-label='New step'><button type='button'>${icon('plus')}Add</button></div>`;
    const [count,list,newStep] = root.children;
    const [entry,addButton] = newStep.children;

    function row(step) {
      const item = document.createElement('li');
      item.innerHTML = `<input type='checkbox'><input maxlength='200'><button type='button' data-move='up'>${icon('down')}</button><button type='button' data-move='down'>${icon('down')}</button><button type='button' data-remove>${icon('close')}</button>`;
      item.children[0].checked = step.done;
      item.children[1].value = step.text;
      item.step = step;
      return item;
    }
    const read = () => normalize(Array.from(list.children,item => ({...item.step, done:item.children[0].checked, text:item.children[1].value})));
    function update() {
      Array.from(list.children).forEach((item,index) => {
        const [done,text,up,down,remove] = item.children;
        const name = `step ${index + 1}`;
        done.setAttribute('aria-label',`Complete ${name}`);
        text.setAttribute('aria-label',`Text of ${name}`);
        up.setAttribute('aria-label',`Move ${name} up`);
        down.setAttribute('aria-label',`Move ${name} down`);
        remove.setAttribute('aria-label',`Remove ${name}`);
        up.disabled = index === 0;
        down.disabled = index === list.children.length - 1;
      });
      const {done,total} = progress(read());
      const message = total ? `${done}/${total} completed` : '';
      if (count.textContent !== message) count.textContent = message;
    }
    function add() {
      const text = entry.value.trim();
      if (!text) return;
      list.append(row({id:crypto.randomUUID(), text, done:false}));
      entry.value = '';
      update();
    }
    function set(next) {
      entry.value = '';
      list.replaceChildren(...normalize(next).map(row));
      update();
    }

    addButton.onclick = () => { add(); entry.focus(); };
    list.oninput = list.onchange = update;
    list.onclick = event => {
      const button = event.target.closest('button');
      if (!button) return;
      const item = button.closest('li');
      if (button.dataset.move) {
        if (button.dataset.move === 'up') item.previousElementSibling.before(item);
        else item.nextElementSibling.after(item);
        update();
        // Moving a row drops focus, and the same button may now be disabled.
        (button.disabled ? item.querySelector('[data-move]:enabled') : button).focus();
      } else {
        const next = item.nextElementSibling ?? item.previousElementSibling;
        item.remove();
        update();
        (next?.querySelector('[data-remove]') ?? entry).focus();
      }
    };
    // Enter adds a step instead of submitting the surrounding form.
    root.onkeydown = event => {
      if (event.key !== 'Enter' || event.isComposing || event.target.tagName !== 'INPUT') return;
      event.preventDefault();
      if (event.target === entry) add();
    };

    set(steps);
    // value() also keeps a step that was typed but not added yet.
    return {set, value:() => { add(); return read(); }};
  }

  return Object.freeze({normalize,progress,create});
})();
