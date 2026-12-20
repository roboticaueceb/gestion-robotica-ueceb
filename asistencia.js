// ==========================================
// MÓDULO: CONTROL DE ASISTENCIA
// ==========================================

const asistState = {
  subtab: 'pase', // 'pase' | 'resumen'
  salonId: '',
  grupo: 'Grupo Salón Robótica',
  fecha: hoyIso(),
  espacio: 'Salón de Robótica',
  resLapsoId: '',
  resSalonId: '',
  resGrupo: 'todos',
};

const ESTADOS_ASIST = {
  presente: { label: 'Presente', short: 'P', cls: 'asist-p' },
  ausente: { label: 'Ausente', short: 'A', cls: 'asist-a' },
  tarde: { label: 'Tarde', short: 'T', cls: 'asist-t' },
  justificado: { label: 'Justificado', short: 'J', cls: 'asist-j' },
};

function obtenerAsistenciaDia(estId, fecha) {
  return state.asistencia.find((a) => a.estudiante_id === estId && a.fecha === fecha) || null;
}

function cambiarSubtabAsistencia(tab) {
  asistState.subtab = tab;
  $$('.subtab-btn[data-asist-tab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.asistTab === tab);
  });
  $$('.asist-subtab-view').forEach((v) => {
    v.classList.toggle('hidden', v.id !== `asist-tab-${tab}`);
  });
}

function actualizarContadorAsistencia() {
  const filas = Array.from($$('#tabla-asistencia-body tr[data-est-id]'));
  const sucios = filas.filter((tr) => tr.dataset.dirty === 'true').length;

  let p = 0, a = 0, t = 0, j = 0;
  filas.forEach((tr) => {
    const est = tr.dataset.estado;
    if (est === 'presente') p++;
    else if (est === 'ausente') a++;
    else if (est === 'tarde') t++;
    else if (est === 'justificado') j++;
  });

  $('#asist-resumen-dia').innerHTML = `
    <span class="porcentaje-chip completo"><strong>Presentes:</strong> <span class="mono">${p}</span></span>
    <span class="porcentaje-chip ${a > 0 ? 'excedido' : ''}"><strong>Ausentes:</strong> <span class="mono">${a}</span></span>
    <span class="porcentaje-chip"><strong>Tarde:</strong> <span class="mono">${t}</span></span>
    <span class="porcentaje-chip"><strong>Justificados:</strong> <span class="mono">${j}</span></span>
  `;

  const badge = $('#asist-dirty-count');
  if (sucios > 0) {
    badge.textContent = `${sucios} cambio${sucios === 1 ? '' : 's'} sin guardar`;
    badge.className = 'badge badge-warning';
  } else {
    badge.textContent = 'Todo guardado';
    badge.className = 'badge badge-success';
  }
}

window.renderAsistenciaModule = function renderAsistenciaModule() {
  const lapsoActivo = getLapsoActivo();

  if (!asistState.salonId || !state.salones.some((s) => s.id === asistState.salonId)) {
    asistState.salonId = state.salones[0]?.id || '';
  }
  if (!asistState.resSalonId || !state.salones.some((s) => s.id === asistState.resSalonId)) {
    asistState.resSalonId = state.salones[0]?.id || '';
  }
  if (!asistState.resLapsoId || (asistState.resLapsoId !== 'todos' && !state.lapsos.some((l) => l.id === asistState.resLapsoId))) {
    asistState.resLapsoId = lapsoActivo ? lapsoActivo.id : 'todos';
  }

  renderSelectoresAsistencia();
  renderPaseDeLista();
  renderResumenAsistencia();
};

function renderSelectoresAsistencia() {
  const optsSalones = state.salones
    .map((s) => `<option value="${s.id}">${escapeHtml(s.nivel)} — ${escapeHtml(s.nombre)}</option>`)
    .join('');

  $('#asist-filtro-salon').innerHTML = optsSalones;
  $('#asist-filtro-salon').value = asistState.salonId;
  $('#asist-filtro-grupo').value = asistState.grupo;
  $('#asist-fecha').value = asistState.fecha;
  $('#asist-espacio').value = asistState.espacio;

  $('#asist-res-lapso').innerHTML = `<option value="todos">Todas las fechas</option>` +
    state.lapsos.map((l) => `<option value="${l.id}">${escapeHtml(l.nombre)}${l.activo ? ' (Activo)' : ''}</option>`).join('');
  $('#asist-res-lapso').value = asistState.resLapsoId;

  $('#asist-res-salon').innerHTML = optsSalones;
  $('#asist-res-salon').value = asistState.resSalonId;
  $('#asist-res-grupo').value = asistState.resGrupo;
}

function renderPaseDeLista() {
  const estsSalon = state.estudiantes.filter((e) => e.salon_id === asistState.salonId);
  const estsVisibles = estsSalon.filter((e) =>
    asistState.grupo === 'todos' ? true : e.grupo === asistState.grupo
  );

  const tbody = $('#tabla-asistencia-body');

  if (estsSalon.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="small-muted">No hay estudiantes cargados en este salón todavía.</td></tr>`;
    $('#asist-resumen-dia').innerHTML = '';
    return;
  }

  if (estsVisibles.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="small-muted">No hay estudiantes en <strong>${escapeHtml(asistState.grupo)}</strong> para este salón.</td></tr>`;
    $('#asist-resumen-dia').innerHTML = '';
    return;
  }

  tbody.innerHTML = estsVisibles.map((est, idx) => {
    const reg = obtenerAsistenciaDia(est.id, asistState.fecha);
    const estadoActual = reg?.estado || '';
    const regPor = reg?.registrado_por
      ? state.perfiles.find((p) => p.id === reg.registrado_por)?.nombre
      : null;

    const botones = Object.entries(ESTADOS_ASIST).map(([key, meta]) => `
      <button type="button"
        class="asist-pill ${meta.cls} ${estadoActual === key ? 'active' : ''}"
        data-set-asist="${key}"
        title="${meta.label}">
        ${meta.short} · ${meta.label}
      </button>
    `).join('');

    return `
      <tr data-est-id="${est.id}" data-estado="${estadoActual}" data-dirty="false">
        <td class="mono">${idx + 1}</td>
        <td>
          <strong>${escapeHtml(est.nombre_completo)}</strong>
          <div class="small-muted">
            <span class="tag-grupo">${escapeHtml(est.grupo)}</span>
            ${reg?.espacio ? ` · ${iconoEspacio(reg.espacio)}${escapeHtml(reg.espacio)}` : ''}
            ${regPor ? ` · ${escapeHtml(regPor)}` : ''}
          </div>
        </td>
        <td>
          <div class="asist-pills">${botones}</div>
        </td>
        <td>
          <input type="text" class="input-obs asist-obs" placeholder="Observación..."
            value="${escapeHtml(reg?.observacion || '')}" />
        </td>
      </tr>
    `;
  }).join('');

  actualizarContadorAsistencia();
}

function marcarTodosPresentes() {
  const filas = $$('#tabla-asistencia-body tr[data-est-id]');
  if (filas.length === 0) return;

  filas.forEach((tr) => {
    if (tr.dataset.estado !== 'presente') {
      tr.dataset.estado = 'presente';
      tr.dataset.dirty = 'true';
      tr.querySelectorAll('.asist-pill').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.setAsist === 'presente');
      });
    }
  });

  actualizarContadorAsistencia();
  showToast('Todos marcados como presentes. Pulsa "Guardar asistencia" para confirmar.');
}

async function guardarAsistencia() {
  const filasSucias = Array.from($$('#tabla-asistencia-body tr[data-dirty="true"]'));
  if (filasSucias.length === 0) {
    showToast('No hay cambios pendientes por guardar.');
    return;
  }

  const payload = [];
  for (const tr of filasSucias) {
    const estado = tr.dataset.estado;
    if (!estado) continue;
    payload.push({
      salon_id: asistState.salonId,
      estudiante_id: tr.dataset.estId,
      fecha: asistState.fecha,
      espacio: asistState.espacio,
      estado,
      observacion: tr.querySelector('.asist-obs').value.trim() || null,
      registrado_por: state.user.id,
    });
  }

  if (payload.length === 0) {
    showToast('Selecciona al menos un estado de asistencia antes de guardar.');
    return;
  }

  const btn = $('#btn-asist-guardar');
  btn.disabled = true;

  const { error } = await db
    .from('asistencia')
    .upsert(payload, { onConflict: 'estudiante_id,fecha' });

  btn.disabled = false;

  if (error) {
    showToast('Error al guardar asistencia: ' + (error.message || ''));
    console.error(error);
    return;
  }

  showToast(`Asistencia guardada (${payload.length} estudiante${payload.length === 1 ? '' : 's'}).`);
  await cargarDatosIniciales();
}

function renderResumenAsistencia() {
  const lapso = state.lapsos.find((l) => l.id === asistState.resLapsoId) || null;
  const rangoEl = $('#asist-res-rango-info');
  if (rangoEl) {
    rangoEl.textContent = lapso
      ? `Rango: ${formatFecha(lapso.fecha_inicio)} al ${formatFecha(lapso.fecha_fin)}`
      : 'Mostrando todo el historial registrado';
  }

  const ests = state.estudiantes.filter((e) => {
    if (e.salon_id !== asistState.resSalonId) return false;
    if (asistState.resGrupo !== 'todos' && e.grupo !== asistState.resGrupo) return false;
    return true;
  });

  const tbody = $('#tabla-asist-resumen');
  if (ests.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="small-muted">No hay estudiantes para mostrar con estos filtros.</td></tr>`;
    return;
  }

  const registrosSalon = state.asistencia.filter((a) => {
    if (a.salon_id !== asistState.resSalonId) return false;
    if (lapso) {
      if (a.fecha < lapso.fecha_inicio || a.fecha > lapso.fecha_fin) return false;
    }
    return true;
  });

  tbody.innerHTML = ests.map((est, idx) => {
    const regs = registrosSalon.filter((r) => r.estudiante_id === est.id);
    const total = regs.length;
    const p = regs.filter((r) => r.estado === 'presente').length;
    const t = regs.filter((r) => r.estado === 'tarde').length;
    const j = regs.filter((r) => r.estado === 'justificado').length;
    const a = regs.filter((r) => r.estado === 'ausente').length;

    const pct = total > 0 ? Math.round(((p + t) / total) * 100) : null;
    const badgeCls = pct === null
      ? 'badge-neutral'
      : pct >= 85
        ? 'badge-success'
        : pct >= 75
          ? 'badge-warning'
          : 'badge-danger';

    return `
      <tr>
        <td class="mono">${idx + 1}</td>
        <td>
          <strong>${escapeHtml(est.nombre_completo)}</strong>
          <div><span class="tag-grupo">${escapeHtml(est.grupo)}</span></div>
        </td>
        <td class="num-col">${total}</td>
        <td class="num-col">${p}</td>
        <td class="num-col">${t}</td>
        <td class="num-col">${j}</td>
        <td class="num-col">
          ${a > 0 ? `<span class="badge badge-danger">${a}</span>` : '0'}
        </td>
        <td class="num-col">
          <span class="badge ${badgeCls}">${pct === null ? '—' : `${pct}%`}</span>
        </td>
      </tr>
    `;
  }).join('');
}

window.initAsistenciaUI = function initAsistenciaUI() {
  $$('.subtab-btn[data-asist-tab]').forEach((btn) => {
    btn.addEventListener('click', () => cambiarSubtabAsistencia(btn.dataset.asistTab));
  });

  $('#asist-filtro-salon').addEventListener('change', (e) => {
    asistState.salonId = e.target.value;
    renderPaseDeLista();
  });

  $('#asist-filtro-grupo').addEventListener('change', (e) => {
    asistState.grupo = e.target.value;
    // Sincroniza automáticamente el espacio correspondiente al grupo elegido
    if (asistState.grupo === 'Grupo Salón Robótica') {
      asistState.espacio = 'Salón de Robótica';
      $('#asist-espacio').value = 'Salón de Robótica';
    } else if (asistState.grupo === 'Grupo Salón Informática') {
      asistState.espacio = 'Salón de Informática';
      $('#asist-espacio').value = 'Salón de Informática';
    }
    renderPaseDeLista();
  });

  $('#asist-fecha').addEventListener('change', (e) => {
    asistState.fecha = e.target.value || hoyIso();
    renderPaseDeLista();
  });
  $('#asist-espacio').addEventListener('change', (e) => {
    asistState.espacio = e.target.value;
  });

  $('#btn-asist-todos-presentes').addEventListener('click', marcarTodosPresentes);
  $('#btn-asist-guardar').addEventListener('click', guardarAsistencia);

  $('#tabla-asistencia-body').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-set-asist]');
    if (!btn) return;
    const tr = btn.closest('tr[data-est-id]');
    if (!tr) return;

    const nuevoEstado = btn.dataset.setAsist;
    tr.dataset.estado = nuevoEstado;
    tr.dataset.dirty = 'true';
    tr.querySelectorAll('.asist-pill').forEach((b) => {
      b.classList.toggle('active', b.dataset.setAsist === nuevoEstado);
    });
    actualizarContadorAsistencia();
  });

  $('#tabla-asistencia-body').addEventListener('input', (e) => {
    if (e.target.classList.contains('asist-obs')) {
      const tr = e.target.closest('tr[data-est-id]');
      if (tr) {
        tr.dataset.dirty = 'true';
        actualizarContadorAsistencia();
      }
    }
  });

  $('#asist-res-lapso').addEventListener('change', (e) => {
    asistState.resLapsoId = e.target.value;
    renderResumenAsistencia();
  });
  $('#asist-res-salon').addEventListener('change', (e) => {
    asistState.resSalonId = e.target.value;
    renderResumenAsistencia();
  });
  $('#asist-res-grupo').addEventListener('change', (e) => {
    asistState.resGrupo = e.target.value;
    renderResumenAsistencia();
  });
};
