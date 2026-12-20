// ==========================================
// MÓDULO: REGISTRO ANECDÓTICO
// ==========================================

const anecState = {
  filtroLapsoId: '',
  filtroSalonId: 'todos',
  filtroTipo: 'todos',
  busqueda: '',
  editandoId: null,
};

const TIPOS_ANEC = {
  observacion: { label: 'Observación', cls: 'badge-neutral' },
  conducta: { label: 'Conducta', cls: 'badge-warning' },
  academico: { label: 'Académico', cls: 'badge-primary' },
  logro: { label: 'Logro', cls: 'badge-success' },
  incidencia: { label: 'Incidencia', cls: 'badge-danger' },
};

window.renderAnecdotarioModule = function renderAnecdotarioModule() {
  const lapsoActivo = getLapsoActivo();
  if (!anecState.filtroLapsoId || (anecState.filtroLapsoId !== 'todos' && !state.lapsos.some((l) => l.id === anecState.filtroLapsoId))) {
    anecState.filtroLapsoId = lapsoActivo ? lapsoActivo.id : 'todos';
  }

  renderSelectoresAnecdotario();
  renderListaAnecdotario();
};

function renderSelectoresAnecdotario() {
  const optsSalones = state.salones
    .map((s) => `<option value="${s.id}">${escapeHtml(s.nivel)} — ${escapeHtml(s.nombre)}</option>`)
    .join('');

  // Selector de salón en el formulario
  const selFormSalon = $('#anec-salon');
  const prevFormSalon = selFormSalon.value || state.salones[0]?.id || '';
  selFormSalon.innerHTML = optsSalones;
  if (state.salones.some((s) => s.id === prevFormSalon)) selFormSalon.value = prevFormSalon;

  poblarEstudiantesAnecdotario(selFormSalon.value, $('#anec-estudiante').value);

  if (!$('#anec-fecha').value) {
    $('#anec-fecha').value = hoyIso();
  }

  // Filtros del historial
  $('#anec-filtro-lapso').innerHTML = `<option value="todos">Todos los lapsos</option>` +
    state.lapsos.map((l) => `<option value="${l.id}">${escapeHtml(l.nombre)}${l.activo ? ' (Activo)' : ''}</option>`).join('');
  $('#anec-filtro-lapso').value = anecState.filtroLapsoId;

  $('#anec-filtro-salon').innerHTML = `<option value="todos">Todos los salones</option>` + optsSalones;
  $('#anec-filtro-salon').value = anecState.filtroSalonId;
  $('#anec-filtro-tipo').value = anecState.filtroTipo;
}

function poblarEstudiantesAnecdotario(salonId, valorSeleccionado = '') {
  const ests = state.estudiantes.filter((e) => e.salon_id === salonId);
  const sel = $('#anec-estudiante');
  sel.innerHTML = `<option value="">— Todo el salón (registro grupal) —</option>` +
    ests.map((e) => `<option value="${e.id}">${escapeHtml(e.nombre_completo)} (${escapeHtml(e.grupo)})</option>`).join('');

  if (valorSeleccionado && ests.some((e) => e.id === valorSeleccionado)) {
    sel.value = valorSeleccionado;
  } else {
    sel.value = '';
  }
}

function renderListaAnecdotario() {
  const q = anecState.busqueda.trim().toLowerCase();

  const lista = state.anecdotario.filter((item) => {
    if (anecState.filtroLapsoId !== 'todos' && item.lapso_id !== anecState.filtroLapsoId) return false;
    if (anecState.filtroSalonId !== 'todos' && item.salon_id !== anecState.filtroSalonId) return false;
    if (anecState.filtroTipo !== 'todos' && item.tipo !== anecState.filtroTipo) return false;

    if (q) {
      const est = state.estudiantes.find((e) => e.id === item.estudiante_id);
      const salon = state.salones.find((s) => s.id === item.salon_id);
      const texto = `${est?.nombre_completo || 'todo el salon'} ${salon?.nombre || ''} ${item.descripcion || ''}`.toLowerCase();
      if (!texto.includes(q)) return false;
    }
    return true;
  });

  $('#anec-contador').textContent = `${lista.length} registro${lista.length === 1 ? '' : 's'}`;

  const wrap = $('#anec-lista');
  if (lista.length === 0) {
    wrap.innerHTML = `<div class="empty-inline">No hay registros anecdóticos con los filtros actuales.</div>`;
    return;
  }

  wrap.innerHTML = lista.map((item) => {
    const salon = state.salones.find((s) => s.id === item.salon_id);
    const est = item.estudiante_id ? state.estudiantes.find((e) => e.id === item.estudiante_id) : null;
    const autor = state.perfiles.find((p) => p.id === item.autor_id);
    const tipoMeta = TIPOS_ANEC[item.tipo] || TIPOS_ANEC.observacion;
    const puedeGestionar = esAdmin() || item.autor_id === state.user?.id;

    return `
      <article class="anec-item">
        <div class="anec-item-header">
          <div class="actions-cell">
            <span class="badge ${tipoMeta.cls}">${tipoMeta.label}</span>
            <span class="badge ${badgeNivel(salon?.nivel)}">${escapeHtml(salon?.nombre || 'Salón')}</span>
            <strong>${est ? escapeHtml(est.nombre_completo) : 'Registro grupal (todo el salón)'}</strong>
          </div>
          <div class="actions-cell">
            <span class="small-muted">${formatFecha(item.fecha)}</span>
            ${puedeGestionar
              ? `<button type="button" class="btn btn-secondary btn-sm" data-edit-anec="${item.id}">Editar</button>
                 <button type="button" class="btn btn-danger btn-sm" data-del-anec="${item.id}">Borrar</button>`
              : ''}
          </div>
        </div>
        <p class="anec-desc">${escapeHtml(item.descripcion)}</p>
        <div class="small-muted">
          ${item.espacio ? `${iconoEspacio(item.espacio)} ${escapeHtml(item.espacio)} · ` : ''}
          Registrado por: <strong>${autor ? escapeHtml(autor.nombre) : 'Equipo'}</strong>
        </div>
      </article>
    `;
  }).join('');
}

function resetFormAnecdotario() {
  anecState.editandoId = null;
  $('#anec-id').value = '';
  $('#anec-form-titulo').textContent = 'Nuevo registro anecdótico';
  $('#anec-descripcion').value = '';
  $('#anec-fecha').value = hoyIso();
  $('#anec-tipo').value = 'observacion';
  $('#anec-estudiante').value = '';
  $('#btn-anec-cancelar').classList.add('hidden');
  $('#btn-anec-guardar').textContent = 'Guardar registro';
}

function cargarEdicionAnecdotario(id) {
  const item = state.anecdotario.find((x) => x.id === id);
  if (!item) return;

  anecState.editandoId = id;
  $('#anec-id').value = item.id;
  $('#anec-form-titulo').textContent = 'Editar registro anecdótico';
  $('#anec-salon').value = item.salon_id;
  poblarEstudiantesAnecdotario(item.salon_id, item.estudiante_id || '');
  $('#anec-tipo').value = item.tipo || 'observacion';
  $('#anec-espacio').value = item.espacio || 'Salón de Robótica';
  $('#anec-fecha').value = item.fecha || hoyIso();
  $('#anec-descripcion').value = item.descripcion || '';

  $('#btn-anec-cancelar').classList.remove('hidden');
  $('#btn-anec-guardar').textContent = 'Actualizar registro';
  $('#anec-descripcion').focus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function guardarAnecdotario(e) {
  e.preventDefault();
  const editId = $('#anec-id').value;
  const descripcion = $('#anec-descripcion').value.trim();
  if (!descripcion) return;

  const payload = {
    salon_id: $('#anec-salon').value,
    estudiante_id: $('#anec-estudiante').value || null,
    tipo: $('#anec-tipo').value,
    espacio: $('#anec-espacio').value || 'Otro',
    fecha: $('#anec-fecha').value || hoyIso(),
    descripcion,
  };

  const btn = $('#btn-anec-guardar');
  btn.disabled = true;

  let error;
  if (editId) {
    ({ error } = await db.from('anecdotario').update(payload).eq('id', editId));
  } else {
    payload.lapso_id = getLapsoActivo()?.id || null;
    payload.autor_id = state.user.id;
    ({ error } = await db.from('anecdotario').insert(payload));
  }

  btn.disabled = false;

  if (error) {
    showToast('No se pudo guardar el registro: ' + (error.message || ''));
    console.error(error);
    return;
  }

  resetFormAnecdotario();
  showToast(editId ? 'Registro actualizado.' : 'Registro guardado en el anecdotario.');
  await cargarDatosIniciales();
}

async function borrarAnecdotario(id) {
  if (!confirm('¿Eliminar este registro del anecdotario?')) return;
  const { error } = await db.from('anecdotario').delete().eq('id', id);
  if (error) {
    showToast('No se pudo eliminar el registro.');
    console.error(error);
    return;
  }
  if (anecState.editandoId === id) resetFormAnecdotario();
  showToast('Registro eliminado.');
  await cargarDatosIniciales();
}

window.initAnecdotarioUI = function initAnecdotarioUI() {
  $('#anec-salon').addEventListener('change', (e) => {
    poblarEstudiantesAnecdotario(e.target.value, '');
  });

  $('#form-anecdotario').addEventListener('submit', guardarAnecdotario);
  $('#btn-anec-cancelar').addEventListener('click', resetFormAnecdotario);

  $('#anec-filtro-lapso').addEventListener('change', (e) => {
    anecState.filtroLapsoId = e.target.value;
    renderListaAnecdotario();
  });
  $('#anec-filtro-salon').addEventListener('change', (e) => {
    anecState.filtroSalonId = e.target.value;
    renderListaAnecdotario();
  });
  $('#anec-filtro-tipo').addEventListener('change', (e) => {
    anecState.filtroTipo = e.target.value;
    renderListaAnecdotario();
  });
  $('#anec-buscar').addEventListener('input', (e) => {
    anecState.busqueda = e.target.value;
    renderListaAnecdotario();
  });

  $('#anec-lista').addEventListener('click', (e) => {
    const editId = e.target.dataset.editAnec;
    const delId = e.target.dataset.delAnec;
    if (editId) cargarEdicionAnecdotario(editId);
    if (delId) borrarAnecdotario(delId);
  });
};
