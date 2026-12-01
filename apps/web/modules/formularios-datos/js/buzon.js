(function () {
  const UI = window.CIYA_UI;
  const Store = window.CIYA_STORE;
  const Data = window.CIYA_DATA;
  const esc = UI.escapeHtml;

  function template() {
    const areas = Data.carreras.map(function (c) {
      return '<option value="' + esc(c.nombre) + '">' + esc(c.nombre) + '</option>';
    }).join('') +
      '<option value="Decanato / Administración">Decanato / Administración</option>' +
      '<option value="Laboratorios CIYA">Laboratorios CIYA</option>' +
      '<option value="Otra área">Otra área</option>';
    return `
      <form class="card" id="form-deseo">
        ${UI.personLookupTemplate('des-autor', {
          label: 'Nombre del autor',
          hint: '',
          resultsLabel: 'Autores encontrados',
          changeLabel: 'Cambiar autor'
        })}
        <div class="field"><label for="des-rol">Rol</label><select id="des-rol" required><option value="estudiante">Estudiante</option><option value="docente">Docente</option></select></div>
        <div class="field"><label for="des-carrera">Carrera / Área</label><select id="des-carrera" required>${areas}</select></div>
        <div class="field" id="des-carrera-otra-wrap" hidden><label for="des-carrera-otra">Especifica el área</label><input id="des-carrera-otra" maxlength="120"></div>
        <div class="field">
          <label for="des-frase">Frase inspiradora o meta para 2027</label>
          <textarea id="des-frase" maxlength="280" required aria-describedby="des-frase-counter"></textarea>
          <p class="hint character-counter" id="des-frase-counter"></p>
        </div>
        <button class="btn primary wide" type="submit" disabled>Enviar al buzón</button>
        <p class="hint">Las frases quedan pendientes de aprobación y podrán proyectarse durante la chocolatada final.</p>
      </form>`;
  }

  function init() {
    if (new URLSearchParams(location.search).get('modo') === 'linterna') return;
    const root = document.getElementById('buzon-root');
    if (!root) return;
    root.innerHTML = template();
    const wish = document.getElementById('form-deseo');
    const role = document.getElementById('des-rol');
    const submitButton = wish.querySelector('[type=submit]');
    let author;

    const lookup = UI.bindPersonLookup('des-autor', {
      searchPeople: Store.searchWishAuthors,
      renderIdentity: function (person) { return '<strong>' + esc(person.nombre) + '</strong>'; },
      nameOnly: true,
      searchError: 'No se pudieron buscar autores. Revisa la conexión y vuelve a intentar.',
      resetFormOnChange: false,
      onSelect: function (person) {
        author = person;
        submitButton.disabled = false;
        role.focus();
      },
      onClear: function () {
        author = null;
        submitButton.disabled = true;
      }
    });
    lookup.input.disabled = !Store.configured();

    UI.bindCounter(document.getElementById('des-frase'), document.getElementById('des-frase-counter'), 280);
    const value = function (id) { return document.getElementById(id).value.trim(); };
    const areaSelect = document.getElementById('des-carrera');
    const otherWrap = document.getElementById('des-carrera-otra-wrap');
    const otherInput = document.getElementById('des-carrera-otra');
    areaSelect.addEventListener('change', function () {
      const isOther = areaSelect.value === 'Otra área';
      otherWrap.hidden = !isOther;
      otherInput.required = isOther;
      if (!isOther) otherInput.value = '';
    });
    wish.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (submitButton.disabled || !author) return;
      const carrera = areaSelect.value === 'Otra área' ? (value('des-carrera-otra') || 'Otra área') : value('des-carrera');
      lookup.change.disabled = true;
      try {
        await UI.submit(event, 'wish', {
          autor: author.id, rol: role.value, carrera, frase: value('des-frase')
        }, false, function () {
          wish.reset();
          lookup.clearSelection();
          otherWrap.hidden = true;
          otherInput.required = false;
          UI.toast('Frase enviada a curaduría.');
          lookup.input.focus();
        });
      } finally {
        lookup.change.disabled = false;
        submitButton.disabled = !author;
      }
    });
  }

  window.CIYA_BUZON = { init };
  init();
})();
