// ==========================================
// MÓDULO: NOTAS, REVISIÓN Y NO PRESENTARON
// ==========================================

const notasState = {
  subtab: 'carga', // 'carga' | 'revision' | 'pendientes'
  lapsoId: '',
  salonId: '',
  evalId: '',
  grupo: 'todos',
  espacioTrabajo: 'Salón de Robótica',
};

const ESTADOS_ESTUDIANTE = {
  pendiente: { label: 'Pendiente', cls: 'badge-neutral' },
  presento: { label: 'Presentó', cls: 'badge-success' },
  no_presento: { label: 'No presentó', cls: 'badge-danger' },
  justificado: { label: 'Justificado', cls: 'badge-warning' },
};

// ==========================================
// 1. UTILIDADES Y PERMISOS DEL MÓDULO
// ==========================================

function evaluacionAbierta(ev) {
  if (!ev) return false;
  return ['planificada', 'en_carga', 'requiere_correccion'].includes(ev.estado_revision);
}

function puedeEditarEvaluacionCompleta(ev) {
  if (!ev) return false;
  return esAdmin() || evaluacionAbierta(ev);
}

function puedeEditarFilaNota(ev, nota) {
  if (!ev) return false;
  if (puedeEditarEvaluacionCompleta(ev)) return true;
  // En evaluaciones cerradas, solo se habilitan filas marcadas como 'justificado'
  return nota?.estado_estudiante === 'justificado';
}

function formatFechaHora(isoTs) {
  if (!isoTs) return '—';
  const d = new Date(isoTs);
  return d.toLocaleString('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function calcularEstadoEntrega(ev) {
  const hoy = hoyIso();

  if (ev.fecha_subida_notas) {
    const fechaSubida = toIsoDate(new Date(ev.fecha_subida_notas));
    if (!ev.fecha_limite_entrega) {
      return { texto: `Subida el ${formatFecha(fechaSubida)}`, cls: 'badge-primary' };
    }
    const msDia = 24 * 60 * 60 * 1000;
    const dSub = new Date(`${fechaSubida}T00:00:00Z`).getTime();
    const dLim = new Date(`${ev.fecha_limite_entrega}T00:00:00Z`).getTime();
    const diffDias = Math.round((dSub - dLim) / msDia);

    if (diffDias <= 0) {
      return { texto: 'Entregada a tiempo', cls: 'badge-success' };
    }
    return {
      texto: `Fuera de plazo (+${diffDias} día${diffDias === 1 ? '' : 's'})`,
      cls: 'badge-danger',
    };
  }

  if (ev.fecha_limite_entrega && ev.estado_revision !== 'aprobada' && ev.fecha_limite_entrega < hoy) {
    return { texto: 'Deadline vencido', cls: 'badge-danger' };
  }
  return { texto: ev.fecha_limite_entrega ? `Límite ${formatFecha(ev.fecha_limite_entrega)}` : 'Sin deadline', cls: 'badge-neutral' };
}

function obtenerNota(evalId, estId) {
  return state.notas.find((n) => n.evaluacion_id === evalId && n.estudiante_id === estId) || null;
}

function actualizarContadorCambios() {
  const sucios = $$('#notas-tabla-body tr[data-dirty="true"]').length;
  const badge = $('#notas-dirty-count');
  const btnGuardar = $('#btn-notas-guardar');

  if (sucios > 0) {
    badge.textContent = `${sucios} cambio${sucios === 1 ? '' : 's'} sin guardar`;
    badge.className = 'badge badge-warning';
    if (btnGuardar) btnGuardar.disabled = false;
  } else {
    badge.textContent = 'Todo guardado';
    badge.className = 'badge badge-success';
  }
}

// ==========================================
// 2. RENDERIZADO PRINCIPAL DEL MÓDULO
// ==========================================

window.renderNotasModule = function renderNotasModule() {
  const lapsoActivo = getLapsoActivo();

  if (!notasState.lapsoId || !state.lapsos.some((l) => l.id === notasState.lapsoId)) {
    notasState.lapsoId = lapsoActivo ? lapsoActivo.id : (state.lapsos[0]?.id || '');
  }
  if (!notasState.salonId || !state.salones.some((s) => s.id === notasState.salonId)) {
    notasState.salonId = state.salones[0]?.id || '';
  }

  renderSelectoresCargaNotas();
  renderPlanillaNotas();
  renderPanelRevision();
  renderTabPendientes();
};

window.abrirEvaluacionEnNotas = function abrirEvaluacionEnNotas(evalId) {
  const ev = state.evaluaciones.find((x) => x.id === evalId);
  if (!ev) return;

  notasState.lapsoId = ev.lapso_id;
  notasState.salonId = ev.salon_id;
  notasState.evalId = ev.id;
  notasState.subtab = 'carga';

  cambiarSubtabNotas('carga');
  if (typeof window.cambiarSeccionApp === 'function') {
    window.cambiarSeccionApp('notas');
  }
  window.renderNotasModule();
};

function cambiarSubtabNotas(tab) {
  notasState.subtab = tab;
  $$('.subtab-btn[data-notas-tab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.notasTab === tab);
  });
  $$('.notas-subtab-view').forEach((v) => {
    v.classList.toggle('hidden', v.id !== `notas-tab-${tab}`);
  });
}

// ==========================================
// 3. SUBTAB 1: CARGA DE NOTAS EN PARALELO
// ==========================================

function renderSelectoresCargaNotas() {
  const selLapso = $('#notas-filtro-lapso');
  selLapso.innerHTML = state.lapsos.length
    ? state.lapsos.map((l) => `<option value="${l.id}">${escapeHtml(l.nombre)}${l.activo ? ' (Activo)' : ''}</option>`).join('')
    : '<option value="">Sin lapsos</option>';
  selLapso.value = notasState.lapsoId;

  const selSalon = $('#notas-filtro-salon');
  selSalon.innerHTML = state.salones
    .map((s) => `<option value="${s.id}">${escapeHtml(s.nivel)} — ${escapeHtml(s.nombre)}</option>`)
    .join('');
  selSalon.value = notasState.salonId;

  const evals = state.evaluaciones.filter(
    (ev) => ev.lapso_id === notasState.lapsoId && ev.salon_id === notasState.salonId
  );
  const selEval = $('#notas-filtro-eval');
  if (evals.length === 0) {
    selEval.innerHTML = '<option value="">No hay evaluaciones en este salón</option>';
    notasState.evalId = '';
  } else {
    selEval.innerHTML = evals
      .map((ev) => `<option value="${ev.id}">${formatFecha(ev.fecha_aplicacion)} — ${escapeHtml(ev.titulo)} (${ev.porcentaje}%)</option>`)
      .join('');
    if (!evals.some((e) => e.id === notasState.evalId)) {
      notasState.evalId = evals[0].id;
    }
    selEval.value = notasState.evalId;
  }

  $('#notas-filtro-grupo').value = notasState.grupo;
  $('#notas-espacio-trabajo').value = notasState.espacioTrabajo;
}

function renderPlanillaNotas() {
  const banner = $('#notas-eval-banner');
  const cardPlanilla = $('#notas-planilla-card');
  const ev = state.evaluaciones.find((x) => x.id === notasState.evalId);

  if (!ev) {
    banner.innerHTML = `
      <div class="empty-state">
        <h3>Sin evaluación seleccionada</h3>
        <p>Crea una evaluación para este salón en <strong>Calendario y Evaluaciones</strong> para comenzar a cargar notas.</p>
      </div>
    `;
    cardPlanilla.classList.add('hidden');
    return;
  }

  cardPlanilla.classList.remove('hidden');

  const salon = state.salones.find((s) => s.id === ev.salon_id);
  const estadoMeta = ESTADOS_EVAL[ev.estado_revision] || ESTADOS_EVAL.planificada;
  const entrega = calcularEstadoEntrega(ev);
  const editableCompleta = puedeEditarEvaluacionCompleta(ev);
  const rubrica = Array.isArray(ev.rubrica) ? ev.rubrica : [];

  const estsSalon = state.estudiantes.filter((e) => e.salon_id === ev.salon_id);
  const notasEval = state.notas.filter((n) => n.evaluacion_id === ev.id);
  const countPresento = notasEval.filter((n) => n.estado_estudiante === 'presento').length;
  const countNoPres = notasEval.filter((n) => n.estado_estudiante === 'no_presento').length;
  const countJust = notasEval.filter((n) => n.estado_estudiante === 'justificado').length;

  // Botones de flujo según rol y estado
  const textoBtnDetalle = motivoBloqueoEvaluacion(ev) ? 'Ver detalle' : 'Editar evaluación';
  let botonesFlujo = `<button type="button" class="btn btn-secondary btn-sm" id="btn-editar-eval-notas">${textoBtnDetalle}</button>`;

  if (!esAdmin() && evaluacionAbierta(ev)) {
    botonesFlujo += `<button type="button" class="btn btn-primary btn-sm" id="btn-enviar-revision">📤 Enviar a revisión</button>`;
  }
  if (esAdmin()) {
    if (ev.estado_revision !== 'aprobada') {
      botonesFlujo += `<button type="button" class="btn btn-success btn-sm" id="btn-aprobar-eval">✓ Aprobar evaluación</button>`;
    }
    if (ev.estado_revision === 'enviada' || ev.estado_revision === 'aprobada') {
      botonesFlujo += `<button type="button" class="btn btn-warning btn-sm" id="btn-devolver-eval">↩ Devolver a corrección</button>`;
    }
  }

  let avisoBloqueo = '';
  if (!editableCompleta) {
    if (countJust > 0) {
      avisoBloqueo = `
        <div class="alert alert-warning" style="margin-top:0.75rem;">
          Evaluación en estado <strong>${estadoMeta.label}</strong>. Las notas generales están congeladas, pero tienes <strong>${countJust} estudiante(s) justificado(s) habilitado(s)</strong> para cargar su calificación de recuperación (al guardar, su fila se volverá a bloquear).
        </div>`;
    } else {
      avisoBloqueo = `
        <div class="alert alert-warning" style="margin-top:0.75rem;">
          Esta evaluación está en estado <strong>${estadoMeta.label}</strong>. Las notas están congeladas; solo se habilitarán filas individuales si la coordinación marca un estudiante como justificado.
        </div>`;
    }
  }

  const avisoComentario = ev.comentario_coordinacion
    ? `<div class="alert ${ev.estado_revision === 'requiere_correccion' ? 'alert-error' : 'alert-warning'}" style="margin-top:0.75rem;">
         <strong>Observación de coordinación:</strong> ${escapeHtml(ev.comentario_coordinacion)}
       </div>`
    : '';

  banner.innerHTML = `
    <div class="eval-banner-top">
      <div>
        <div class="actions-cell" style="margin-bottom:0.35rem;">
          <span class="badge ${badgeNivel(salon?.nivel)}">${escapeHtml(salon?.nombre || '')}</span>
          <span class="badge ${estadoMeta.cls}">${estadoMeta.label}</span>
          <span class="badge ${entrega.cls}">${entrega.texto}</span>
        </div>
        <h3 style="margin-bottom:0.2rem;">${escapeHtml(ev.titulo)}</h3>
        <div class="small-muted">
          Aplicación: <strong>${formatFecha(ev.fecha_aplicacion)}</strong> ·
          Peso: <strong>${ev.porcentaje}%</strong> ·
          Puntaje máx: <strong>${ev.puntaje_maximo} pts</strong> ·
          ${ev.fecha_subida_notas ? `Enviada: <strong>${formatFechaHora(ev.fecha_subida_notas)}</strong>` : 'Aún no enviada a revisión'}
        </div>
      </div>
      <div class="actions-cell">
        ${botonesFlujo}
      </div>
    </div>
    <div class="eval-stats-row">
      <span class="porcentaje-chip"><strong>Total salón:</strong> ${estsSalon.length}</span>
      <span class="porcentaje-chip completo"><strong>Presentaron:</strong> ${countPresento}</span>
      <span class="porcentaje-chip ${countNoPres > 0 ? 'excedido' : ''}"><strong>No presentaron:</strong> ${countNoPres}</span>
      <span class="porcentaje-chip"><strong>Justificados:</strong> ${countJust}</span>
    </div>
    ${avisoComentario}
    ${avisoBloqueo}
  `;

  const estsVisibles = estsSalon.filter((e) => {
    if (notasState.grupo !== 'todos' && e.grupo !== notasState.grupo) return false;
    return true;
  });

  const thead = $('#notas-tabla-head');
  const colsRubrica = rubrica.map((c) =>
    `<th class="num-col" title="${escapeHtml(c.criterio)}">${escapeHtml(c.criterio)}<br /><span class="th-sub">máx ${c.max}</span></th>`
  ).join('');

  thead.innerHTML = `
    <tr>
      <th>#</th>
      <th>Estudiante</th>
      <th>Estado</th>
      ${colsRubrica}
      <th class="num-col">Nota<br /><span class="th-sub">/${ev.puntaje_maximo}</span></th>
      <th>Observación</th>
    </tr>
  `;

  const hayAlgunaFilaEditable = estsVisibles.some((est) =>
    puedeEditarFilaNota(ev, obtenerNota(ev.id, est.id))
  );
  $('#notas-guardar-bar').classList.toggle('hidden', !hayAlgunaFilaEditable || estsVisibles.length === 0);

  const tbody = $('#notas-tabla-body');
  if (estsSalon.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="${5 + rubrica.length}" class="empty-inline">
          No hay estudiantes cargados en este salón todavía.
          <button type="button" class="btn btn-secondary btn-sm" data-goto-estudiantes="true" style="margin-left:0.5rem;">Cargar estudiantes</button>
        </td>
      </tr>
    `;
    return;
  }

  if (estsVisibles.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="${5 + rubrica.length}" class="small-muted">
          No hay estudiantes en <strong>${escapeHtml(notasState.grupo)}</strong> para este salón.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = estsVisibles.map((est, idx) => {
    const nota = obtenerNota(ev.id, est.id);
    const estadoEst = nota?.estado_estudiante || 'pendiente';
    const desglose = nota?.desglose_rubrica || {};
    const evalPor = nota?.evaluado_por
      ? state.perfiles.find((p) => p.id === nota.evaluado_por)?.nombre
      : null;

    const filaEditable = puedeEditarFilaNota(ev, nota);
    const soloRecuperacion = !editableCompleta && filaEditable;
    // Si está justificado y la fila es editable, dejamos los campos de puntaje activos para teclear su recuperación directo
    const bloqueoScores = !filaEditable || estadoEst === 'no_presento';
    const mostrarFechaJust = estadoEst === 'justificado';

    const celdasRubrica = rubrica.map((c) => {
      const val = desglose[c.id] !== undefined && desglose[c.id] !== null ? desglose[c.id] : '';
      return `
        <td class="num-col">
          <input type="number" class="input-score input-rubrica-crit"
            data-crit-id="${escapeHtml(c.id)}"
            min="0" max="${c.max}" step="0.25"
            value="${val}"
            ${bloqueoScores ? 'disabled' : ''} />
        </td>
      `;
    }).join('');

    const notaFinalVal = nota?.nota_final !== undefined && nota?.nota_final !== null ? nota.nota_final : '';
    const notaDirectaDisabled = bloqueoScores || rubrica.length > 0;

    const opcionesEstado = soloRecuperacion
      ? `
          <option value="justificado" ${estadoEst === 'justificado' ? 'selected' : ''}>Justificado (habilitado)</option>
          <option value="presento" ${estadoEst === 'presento' ? 'selected' : ''}>Presentó (recuperación)</option>
        `
      : `
          <option value="pendiente" ${estadoEst === 'pendiente' ? 'selected' : ''}>Pendiente</option>
          <option value="presento" ${estadoEst === 'presento' ? 'selected' : ''}>Presentó</option>
          <option value="no_presento" ${estadoEst === 'no_presento' ? 'selected' : ''}>No presentó</option>
          <option value="justificado" ${estadoEst === 'justificado' ? 'selected' : ''}>Justificado</option>
        `;

    const tagHistorialJust = estadoEst === 'presento' && nota?.fecha_justificacion
      ? ` · <span class="badge badge-warning">Recup. · Just. ${formatFecha(nota.fecha_justificacion)}</span>`
      : '';

    return `
      <tr data-est-id="${est.id}" data-dirty="false" class="nota-row estado-${estadoEst}">
        <td>${idx + 1}</td>
        <td>
          <strong>${escapeHtml(est.nombre_completo)}</strong>
          <div class="small-muted">
            <span class="tag-grupo">${escapeHtml(est.grupo)}</span>
            ${nota?.espacio ? ` · ${iconoEspacio(nota.espacio)} ${escapeHtml(nota.espacio)}` : ''}
            ${evalPor ? ` · ${escapeHtml(evalPor)}` : ''}
            ${tagHistorialJust}
          </div>
        </td>
        <td>
          <select class="select-estado-est" ${filaEditable ? '' : 'disabled'}>
            ${opcionesEstado}
          </select>
          <div class="just-inline-wrap ${mostrarFechaJust ? '' : 'hidden'}">
            <input type="date" class="input-fecha-just"
              value="${nota?.fecha_justificacion || hoyIso()}"
              ${editableCompleta ? '' : 'disabled'}
              title="Fecha de justificación" />
          </div>
        </td>
        ${celdasRubrica}
        <td class="num-col">
          <input type="number" class="input-score input-nota-final ${rubrica.length > 0 ? 'score-auto' : ''}"
            min="0" max="${ev.puntaje_maximo}" step="0.25"
            value="${notaFinalVal}"
            ${notaDirectaDisabled ? 'disabled' : ''} />
        </td>
        <td>
          <input type="text" class="input-obs" placeholder="Nota o motivo..."
            value="${escapeHtml(nota?.observacion || '')}"
            ${filaEditable ? '' : 'disabled'} />
        </td>
      </tr>
    `;
  }).join('');

  actualizarContadorCambios();
}

// ==========================================
// 4. GUARDADO Y FLUJO DE REVISIÓN
// ==========================================

async function guardarNotasPlanilla({ silencioso = false } = {}) {
  const ev = state.evaluaciones.find((x) => x.id === notasState.evalId);
  if (!ev) return false;

  const filasSucias = Array.from($$('#notas-tabla-body tr[data-dirty="true"]'));
  if (filasSucias.length === 0) {
    if (!silencioso) showToast('No hay cambios pendientes por guardar.');
    return true;
  }

  const rubrica = Array.isArray(ev.rubrica) ? ev.rubrica : [];
  const espacioActual = $('#notas-espacio-trabajo').value || 'Salón de Robótica';
  const editableCompleta = puedeEditarEvaluacionCompleta(ev);
  const filasPreparadas = [];

  for (const tr of filasSucias) {
    const estId = tr.dataset.estId;
    const existente = obtenerNota(ev.id, estId);
    const estadoEst = tr.querySelector('.select-estado-est').value;
    const obs = tr.querySelector('.input-obs').value.trim() || null;
    const fechaJustInput = tr.querySelector('.input-fecha-just')?.value || null;

    let desglose = {};
    let notaFinal = null;

    if (estadoEst === 'presento') {
      if (rubrica.length > 0) {
        let suma = 0;
        let hayAlgunValor = false;
        for (const c of rubrica) {
          const inp = tr.querySelector(`.input-rubrica-crit[data-crit-id="${c.id}"]`);
          const raw = inp?.value;
          if (raw !== '' && raw !== undefined) {
            const val = Number(raw);
            if (Number.isNaN(val) || val < 0 || val > Number(c.max)) {
              showToast(`Puntaje inválido en "${c.criterio}" (debe estar entre 0 y ${c.max}).`);
              inp.focus();
              return false;
            }
            desglose[c.id] = val;
            suma += val;
            hayAlgunValor = true;
          }
        }
        notaFinal = hayAlgunValor ? Math.round(suma * 100) / 100 : null;
      } else {
        const inpFinal = tr.querySelector('.input-nota-final');
        if (inpFinal.value !== '') {
          const val = Number(inpFinal.value);
          if (Number.isNaN(val) || val < 0 || val > Number(ev.puntaje_maximo)) {
            showToast(`La nota debe estar entre 0 y ${ev.puntaje_maximo}.`);
            inpFinal.focus();
            return false;
          }
          notaFinal = Math.round(val * 100) / 100;
        }
      }
    }

    // Conservar fecha_justificacion como historial cuando un alumno justificado recupera y pasa a 'presento'
    let fechaJustFinal = null;
    if (estadoEst === 'justificado') {
      fechaJustFinal = editableCompleta ? (fechaJustInput || hoyIso()) : (existente?.fecha_justificacion || null);
    } else if (estadoEst === 'presento') {
      fechaJustFinal = existente?.fecha_justificacion || null;
    }

    filasPreparadas.push({
      existenteId: existente?.id || null,
      datos: {
        evaluacion_id: ev.id,
        estudiante_id: estId,
        estado_estudiante: estadoEst,
        espacio: espacioActual,
        desglose_rubrica: desglose,
        nota_final: notaFinal,
        observacion: obs,
        fecha_justificacion: fechaJustFinal,
        evaluado_por: state.user.id,
        actualizado_en: new Date().toISOString(),
      },
    });
  }

  const btn = $('#btn-notas-guardar');
  if (btn) btn.disabled = true;

  let error = null;

  if (editableCompleta) {
    // Evaluación abierta o usuario Admin: upsert normal por lote
    const payload = filasPreparadas.map((f) => f.datos);
    ({ error } = await db.from('notas').upsert(payload, { onConflict: 'evaluacion_id,estudiante_id' }));
  } else {
    // Profe en evaluación cerrada: UPDATE directo solo sobre las filas justificadas (evita el check de INSERT del upsert)
    const resultados = await Promise.all(
      filasPreparadas
        .filter((f) => f.existenteId)
        .map((f) => {
          const { evaluacion_id, estudiante_id, fecha_justificacion, ...soloCamposPermitidos } = f.datos;
          return db.from('notas').update(soloCamposPermitidos).eq('id', f.existenteId);
        })
    );
    const conError = resultados.find((r) => r.error);
    if (conError) error = conError.error;
  }

  if (btn) btn.disabled = false;

  if (error) {
    showToast('Error al guardar notas: ' + (error.message || 'revisa permisos'));
    console.error(error);
    return false;
  }

  if (ev.estado_revision === 'planificada' && editableCompleta) {
    await db.from('evaluaciones').update({ estado_revision: 'en_carga' }).eq('id', ev.id);
  }

  if (!silencioso) {
    showToast(`${filasPreparadas.length} registro(s) guardado(s).`);
  }
  await cargarDatosIniciales();
  return true;
}

async function enviarEvaluacionARevision() {
  const ev = state.evaluaciones.find((x) => x.id === notasState.evalId);
  if (!ev) return;

  if ($$('#notas-tabla-body tr[data-dirty="true"]').length > 0) {
    const ok = await guardarNotasPlanilla({ silencioso: true });
    if (!ok) return;
  }

  const estsSalon = state.estudiantes.filter((e) => e.salon_id === ev.salon_id);
  const notasEval = state.notas.filter((n) => n.evaluacion_id === ev.id);
  const cargados = notasEval.filter((n) => n.estado_estudiante !== 'pendiente').length;
  const pendientes = Math.max(0, estsSalon.length - cargados);

  const msg = pendientes > 0
    ? `Todavía quedan ${pendientes} estudiante(s) en estado Pendiente.\n\nAl enviar a revisión las notas quedarán bloqueadas para edición hasta ser revisadas. ¿Continuar?`
    : 'Al enviar a revisión quedará registrada la fecha/hora de entrega y las notas quedarán bloqueadas para edición. ¿Continuar?';

  if (!confirm(msg)) return;

  const { error } = await db
    .from('evaluaciones')
    .update({
      estado_revision: 'enviada',
      fecha_subida_notas: new Date().toISOString(),
    })
    .eq('id', ev.id);

  if (error) {
    showToast('No se pudo enviar a revisión: ' + (error.message || ''));
    console.error(error);
    return;
  }

  showToast('Evaluación enviada a revisión.');
  await cargarDatosIniciales();
}

async function aprobarEvaluacion(evalId) {
  if (!esAdmin()) return;
  const ev = state.evaluaciones.find((x) => x.id === evalId);
  if (!ev) return;

  if (!confirm(`¿Aprobar definitivamente "${ev.titulo}"?`)) return;

  const updateData = { estado_revision: 'aprobada' };
  if (!ev.fecha_subida_notas) {
    updateData.fecha_subida_notas = new Date().toISOString();
  }

  const { error } = await db.from('evaluaciones').update(updateData).eq('id', evalId);
  if (error) {
    showToast('Error al aprobar evaluación.');
    console.error(error);
    return;
  }

  showToast('Evaluación aprobada.');
  await cargarDatosIniciales();
}

function abrirModalDevolver(evalId) {
  if (!esAdmin()) return;
  const ev = state.evaluaciones.find((x) => x.id === evalId);
  if (!ev) return;
  const salon = state.salones.find((s) => s.id === ev.salon_id);

  $('#dev-eval-id').value = ev.id;
  $('#dev-eval-info').textContent = `${salon?.nombre || ''} — ${ev.titulo}`;
  $('#dev-comentario').value = ev.comentario_coordinacion || '';
  $('#modal-devolver').classList.remove('hidden');
  $('#dev-comentario').focus();
}

function cerrarModalDevolver() {
  $('#modal-devolver').classList.add('hidden');
}

async function confirmarDevolverEvaluacion(e) {
  e.preventDefault();
  if (!esAdmin()) return;

  const evalId = $('#dev-eval-id').value;
  const comentario = $('#dev-comentario').value.trim();

  const { error } = await db
    .from('evaluaciones')
    .update({
      estado_revision: 'requiere_correccion',
      comentario_coordinacion: comentario,
    })
    .eq('id', evalId);

  if (error) {
    showToast('Error al devolver la evaluación.');
    console.error(error);
    return;
  }

  cerrarModalDevolver();
  showToast('Evaluación devuelta a corrección.');
  await cargarDatosIniciales();
}

// ==========================================
// 5. SUBTAB 2: PANEL DE REVISIÓN
// ==========================================

function renderPanelRevision() {
  const selLapso = $('#rev-filtro-lapso');
  const prevLapso = selLapso.value || notasState.lapsoId || 'todos';

  selLapso.innerHTML = `<option value="todos">Todos los lapsos</option>` +
    state.lapsos.map((l) => `<option value="${l.id}">${escapeHtml(l.nombre)}${l.activo ? ' (Activo)' : ''}</option>`).join('');

  selLapso.value = (prevLapso === 'todos' || state.lapsos.some((l) => l.id === prevLapso))
    ? prevLapso
    : (notasState.lapsoId || 'todos');

  const lapsoId = selLapso.value;
  const nivel = $('#rev-filtro-nivel').value;
  const estado = $('#rev-filtro-estado').value;

  const lista = state.evaluaciones.filter((ev) => {
    const salon = state.salones.find((s) => s.id === ev.salon_id);
    if (lapsoId !== 'todos' && ev.lapso_id !== lapsoId) return false;
    if (nivel !== 'todos' && salon?.nivel !== nivel) return false;
    if (estado !== 'todos' && ev.estado_revision !== estado) return false;
    return true;
  });

  const tbody = $('#tabla-revision');
  if (lista.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="small-muted">No hay evaluaciones con estos filtros.</td></tr>`;
    return;
  }

  tbody.innerHTML = lista.map((ev) => {
    const salon = state.salones.find((s) => s.id === ev.salon_id);
    const resp = state.perfiles.find((p) => p.id === ev.profesor_responsable_id);
    const estadoMeta = ESTADOS_EVAL[ev.estado_revision] || ESTADOS_EVAL.planificada;
    const entrega = calcularEstadoEntrega(ev);

    const totalEsts = state.estudiantes.filter((e) => e.salon_id === ev.salon_id).length;
    const notasEv = state.notas.filter((n) => n.evaluacion_id === ev.id);
    const cargados = notasEv.filter((n) => n.estado_estudiante !== 'pendiente').length;
    const sinJust = notasEv.filter((n) => n.estado_estudiante === 'no_presento').length;
    const justPend = notasEv.filter((n) => n.estado_estudiante === 'justificado').length;

    return `
      <tr>
        <td>
          <strong>${escapeHtml(salon?.nombre || '—')}</strong><br />
          <span class="badge ${badgeNivel(salon?.nivel)}">${escapeHtml(salon?.nivel || '')}</span>
        </td>
        <td>
          <strong>${escapeHtml(ev.titulo)}</strong><br />
          <span class="small-muted">${formatFecha(ev.fecha_aplicacion)} · ${ev.porcentaje}%</span>
          ${ev.comentario_coordinacion ? `<div class="small-muted" style="color:var(--danger);">💬 ${escapeHtml(ev.comentario_coordinacion)}</div>` : ''}
        </td>
        <td>${resp ? escapeHtml(resp.nombre) : '<span class="small-muted">—</span>'}</td>
        <td>
          <strong>${cargados} / ${totalEsts}</strong>
          ${sinJust > 0 ? `<br /><span class="badge badge-danger">${sinJust} no pres.</span>` : ''}
          ${justPend > 0 ? `<br /><span class="badge badge-warning">${justPend} justif.</span>` : ''}
        </td>
        <td>
          <span class="badge ${entrega.cls}">${entrega.texto}</span>
          ${ev.fecha_subida_notas ? `<div class="small-muted">${formatFechaHora(ev.fecha_subida_notas)}</div>` : ''}
        </td>
        <td><span class="badge ${estadoMeta.cls}">${estadoMeta.label}</span></td>
        <td class="actions-cell">
          <button type="button" class="btn btn-secondary btn-sm" data-ir-planilla="${ev.id}">Planilla</button>
          ${esAdmin() && ev.estado_revision !== 'aprobada'
            ? `<button type="button" class="btn btn-success btn-sm" data-rev-aprobar="${ev.id}">Aprobar</button>`
            : ''}
          ${esAdmin() && (ev.estado_revision === 'enviada' || ev.estado_revision === 'aprobada')
            ? `<button type="button" class="btn btn-warning btn-sm" data-rev-devolver="${ev.id}">Devolver</button>`
            : ''}
        </td>
      </tr>
    `;
  }).join('');
}

// ==========================================
// 6. SUBTAB 3: NO PRESENTARON Y JUSTIFICADOS
// ==========================================

function renderTabPendientes() {
  const selLapso = $('#pend-filtro-lapso');
  const prevLapso = selLapso.value || notasState.lapsoId || 'todos';
  selLapso.innerHTML = `<option value="todos">Todos los lapsos</option>` +
    state.lapsos.map((l) => `<option value="${l.id}">${escapeHtml(l.nombre)}${l.activo ? ' (Activo)' : ''}</option>`).join('');
  selLapso.value = (prevLapso === 'todos' || state.lapsos.some((l) => l.id === prevLapso))
    ? prevLapso
    : (notasState.lapsoId || 'todos');

  const nivel = $('#pend-filtro-nivel').value;
  const selSalon = $('#pend-filtro-salon');
  const prevSalon = selSalon.value || 'todos';
  const salonesNivel = nivel === 'todos' ? state.salones : state.salones.filter((s) => s.nivel === nivel);

  selSalon.innerHTML = `<option value="todos">Todos los salones</option>` +
    salonesNivel.map((s) => `<option value="${s.id}">${escapeHtml(s.nivel)} — ${escapeHtml(s.nombre)}</option>`).join('');
  selSalon.value = salonesNivel.some((s) => s.id === prevSalon) ? prevSalon : 'todos';

  const lapsoId = selLapso.value;
  const salonId = selSalon.value;

  const evalsFiltradas = state.evaluaciones.filter((ev) => {
    const salon = state.salones.find((s) => s.id === ev.salon_id);
    if (lapsoId !== 'todos' && ev.lapso_id !== lapsoId) return false;
    if (nivel !== 'todos' && salon?.nivel !== nivel) return false;
    if (salonId !== 'todos' && ev.salon_id !== salonId) return false;
    return true;
  });

  const selEval = $('#pend-filtro-eval');
  const prevEval = selEval.value || 'todos';
  selEval.innerHTML = `<option value="todos">Todas las evaluaciones</option>` +
    evalsFiltradas.map((ev) => {
      const s = state.salones.find((x) => x.id === ev.salon_id);
      return `<option value="${ev.id}">${escapeHtml(s?.nombre || '')} — ${escapeHtml(ev.titulo)}</option>`;
    }).join('');
  selEval.value = evalsFiltradas.some((e) => e.id === prevEval) ? prevEval : 'todos';

  const evalFiltroId = selEval.value;
  const evalIdsPermitidos = new Set(
    evalFiltroId === 'todos' ? evalsFiltradas.map((e) => e.id) : [evalFiltroId]
  );

  const sinJustificar = [];
  const justificados = [];

  state.notas.forEach((n) => {
    if (!evalIdsPermitidos.has(n.evaluacion_id)) return;
    if (n.estado_estudiante !== 'no_presento' && n.estado_estudiante !== 'justificado') return;

    const est = state.estudiantes.find((e) => e.id === n.estudiante_id);
    const ev = state.evaluaciones.find((e) => e.id === n.evaluacion_id);
    if (!est || !ev) return;

    const item = { nota: n, est, ev, salon: state.salones.find((s) => s.id === ev.salon_id) };
    if (n.estado_estudiante === 'no_presento') sinJustificar.push(item);
    else justificados.push(item);
  });

  const ordenar = (a, b) => (b.ev.fecha_aplicacion || '').localeCompare(a.ev.fecha_aplicacion || '');
  sinJustificar.sort(ordenar);
  justificados.sort(ordenar);

  $('#kpi-sin-justificar').textContent = sinJustificar.length;
  $('#kpi-justificados').textContent = justificados.length;

  // Tabla 1: Sin justificar
  const tbSin = $('#tabla-sin-justificar');
  if (sinJustificar.length === 0) {
    tbSin.innerHTML = `<tr><td colspan="5" class="small-muted">No hay estudiantes sin justificar con estos filtros.</td></tr>`;
  } else {
    tbSin.innerHTML = sinJustificar.map(({ nota, est, ev, salon }) => {
      // En evaluaciones cerradas, solo admin puede justificar (y así habilitarles la carga)
      const puedeJustificar = puedeEditarEvaluacionCompleta(ev);
      return `
        <tr>
          <td>
            <strong>${escapeHtml(est.nombre_completo)}</strong><br />
            <span class="tag-grupo">${escapeHtml(est.grupo)}</span>
          </td>
          <td>
            <strong>${escapeHtml(salon?.nombre || '')}</strong><br />
            <span class="badge ${badgeNivel(salon?.nivel)}">${escapeHtml(salon?.nivel || '')}</span>
          </td>
          <td>
            <strong>${escapeHtml(ev.titulo)}</strong><br />
            <span class="small-muted">${formatFecha(ev.fecha_aplicacion)}</span>
          </td>
          <td>${nota.observacion ? escapeHtml(nota.observacion) : '<span class="small-muted">—</span>'}</td>
          <td class="actions-cell">
            ${puedeJustificar
              ? `<button type="button" class="btn btn-warning btn-sm" data-open-just="${ev.id}|${est.id}">Marcar justificado</button>`
              : ''}
            <button type="button" class="btn btn-secondary btn-sm" data-ir-planilla="${ev.id}">Ir a notas</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  // Tabla 2: Justificados (habilitados para que el equipo cargue su nota)
  const tbJust = $('#tabla-justificados');
  if (justificados.length === 0) {
    tbJust.innerHTML = `<tr><td colspan="6" class="small-muted">No hay inasistencias justificadas pendientes con estos filtros.</td></tr>`;
  } else {
    tbJust.innerHTML = justificados.map(({ nota, est, ev, salon }) => {
      const puedeAdminJust = puedeEditarEvaluacionCompleta(ev);
      return `
        <tr>
          <td>
            <strong>${escapeHtml(est.nombre_completo)}</strong><br />
            <span class="tag-grupo">${escapeHtml(est.grupo)}</span>
          </td>
          <td>
            <strong>${escapeHtml(salon?.nombre || '')}</strong><br />
            <span class="badge ${badgeNivel(salon?.nivel)}">${escapeHtml(salon?.nivel || '')}</span>
          </td>
          <td>
            <strong>${escapeHtml(ev.titulo)}</strong><br />
            <span class="small-muted">${formatFecha(ev.fecha_aplicacion)}</span>
          </td>
          <td><span class="badge badge-warning">${formatFecha(nota.fecha_justificacion)}</span></td>
          <td>${nota.observacion ? escapeHtml(nota.observacion) : '<span class="small-muted">—</span>'}</td>
          <td class="actions-cell">
            <button type="button" class="btn btn-primary btn-sm" data-ir-planilla="${ev.id}">Cargar nota</button>
            ${puedeAdminJust
              ? `<button type="button" class="btn btn-secondary btn-sm" data-open-just="${ev.id}|${est.id}">Editar</button>
                 <button type="button" class="btn btn-danger btn-sm" data-quitar-just="${ev.id}|${est.id}">Quitar</button>`
              : ''}
          </td>
        </tr>
      `;
    }).join('');
  }
}

// ==========================================
// 7. MODAL RÁPIDO DE JUSTIFICACIÓN CON FECHA
// ==========================================

function abrirModalJustificar(evalId, estId) {
  const ev = state.evaluaciones.find((e) => e.id === evalId);
  const est = state.estudiantes.find((e) => e.id === estId);
  const nota = obtenerNota(evalId, estId);
  if (!ev || !est) return;

  $('#just-eval-id').value = evalId;
  $('#just-est-id').value = estId;
  $('#just-estudiante-info').textContent = `${est.nombre_completo} — ${ev.titulo}`;
  $('#just-fecha').value = nota?.fecha_justificacion || hoyIso();
  $('#just-obs').value = nota?.observacion || '';

  $('#modal-justificar').classList.remove('hidden');
  $('#just-fecha').focus();
}

function cerrarModalJustificar() {
  $('#modal-justificar').classList.add('hidden');
}

async function guardarJustificacionRapida(e) {
  e.preventDefault();
  const evalId = $('#just-eval-id').value;
  const estId = $('#just-est-id').value;
  const fechaJust = $('#just-fecha').value;
  const obs = $('#just-obs').value.trim() || null;
  const existente = obtenerNota(evalId, estId);

  const { error } = await db.from('notas').upsert({
    evaluacion_id: evalId,
    estudiante_id: estId,
    estado_estudiante: 'justificado',
    fecha_justificacion: fechaJust,
    observacion: obs,
    espacio: existente?.espacio || null,
    desglose_rubrica: {},
    nota_final: null,
    evaluado_por: state.user.id,
    actualizado_en: new Date().toISOString(),
  }, { onConflict: 'evaluacion_id,estudiante_id' });

  if (error) {
    showToast('No se pudo guardar la justificación: ' + (error.message || ''));
    console.error(error);
    return;
  }

  cerrarModalJustificar();
  showToast('Justificación registrada. El estudiante quedó habilitado para cargar nota.');
  await cargarDatosIniciales();
}

async function quitarJustificacion(evalId, estId) {
  if (!confirm('¿Quitar la justificación y devolver al estudiante a "No presentó"?')) return;

  const { error } = await db
    .from('notas')
    .update({
      estado_estudiante: 'no_presento',
      fecha_justificacion: null,
      actualizado_en: new Date().toISOString(),
    })
    .eq('evaluacion_id', evalId)
    .eq('estudiante_id', estId);

  if (error) {
    showToast('No se pudo actualizar el registro.');
    console.error(error);
    return;
  }

  showToast('Movido a Sin justificar.');
  await cargarDatosIniciales();
}

// ==========================================
// 8. EVENTOS DE INTERFAZ DEL MÓDULO
// ==========================================

window.initNotasUI = function initNotasUI() {
  $$('.subtab-btn[data-notas-tab]').forEach((btn) => {
    btn.addEventListener('click', () => cambiarSubtabNotas(btn.dataset.notasTab));
  });

  $('#notas-filtro-lapso').addEventListener('change', (e) => {
    notasState.lapsoId = e.target.value;
    notasState.evalId = '';
    renderSelectoresCargaNotas();
    renderPlanillaNotas();
  });

  $('#notas-filtro-salon').addEventListener('change', (e) => {
    notasState.salonId = e.target.value;
    notasState.evalId = '';
    renderSelectoresCargaNotas();
    renderPlanillaNotas();
  });

  $('#notas-filtro-eval').addEventListener('change', (e) => {
    notasState.evalId = e.target.value;
    renderPlanillaNotas();
  });

  $('#notas-filtro-grupo').addEventListener('change', (e) => {
    notasState.grupo = e.target.value;
    renderPlanillaNotas();
  });

  $('#notas-espacio-trabajo').addEventListener('change', (e) => {
    notasState.espacioTrabajo = e.target.value;
  });

  $('#btn-notas-guardar').addEventListener('click', () => guardarNotasPlanilla());

  $('#notas-eval-banner').addEventListener('click', (e) => {
    if (e.target.id === 'btn-editar-eval-notas') {
      const ev = state.evaluaciones.find((x) => x.id === notasState.evalId);
      if (ev) abrirModalEvaluacion({ evaluacion: ev });
    }
    if (e.target.id === 'btn-enviar-revision') enviarEvaluacionARevision();
    if (e.target.id === 'btn-aprobar-eval') aprobarEvaluacion(notasState.evalId);
    if (e.target.id === 'btn-devolver-eval') abrirModalDevolver(notasState.evalId);
  });

  $('#notas-tabla-body').addEventListener('click', (e) => {
    if (e.target.dataset.gotoEstudiantes) {
      if (typeof window.cambiarSeccionApp === 'function') {
        window.cambiarSeccionApp('config');
        const btnEst = $('.subtab-btn[data-subtab="estudiantes"]');
        if (btnEst) btnEst.click();
      }
    }
  });

  $('#notas-tabla-body').addEventListener('change', (e) => {
    const tr = e.target.closest('tr[data-est-id]');
    if (!tr) return;
    tr.dataset.dirty = 'true';

    if (e.target.classList.contains('select-estado-est')) {
      const nuevoEstado = e.target.value;
      tr.className = `nota-row estado-${nuevoEstado}`;

      const ev = state.evaluaciones.find((x) => x.id === notasState.evalId);
      const tieneRubrica = Array.isArray(ev?.rubrica) && ev.rubrica.length > 0;
      const bloquearScores = nuevoEstado === 'no_presento';
      const limpiarScores = nuevoEstado === 'no_presento' || nuevoEstado === 'justificado';

      tr.querySelectorAll('.input-rubrica-crit').forEach((inp) => {
        inp.disabled = bloquearScores;
        if (limpiarScores) inp.value = '';
      });

      const inpFinal = tr.querySelector('.input-nota-final');
      if (inpFinal) {
        inpFinal.disabled = bloquearScores || tieneRubrica;
        if (limpiarScores) inpFinal.value = '';
      }

      const justWrap = tr.querySelector('.just-inline-wrap');
      if (justWrap) {
        justWrap.classList.toggle('hidden', nuevoEstado !== 'justificado');
        const dateInp = justWrap.querySelector('.input-fecha-just');
        if (nuevoEstado === 'justificado' && dateInp && !dateInp.value) {
          dateInp.value = hoyIso();
        }
      }
    }

    actualizarContadorCambios();
  });

  $('#notas-tabla-body').addEventListener('input', (e) => {
    const tr = e.target.closest('tr[data-est-id]');
    if (!tr) return;
    tr.dataset.dirty = 'true';

    // Si escribe un puntaje sobre un alumno 'pendiente' o 'justificado', pasarlo automático a 'presento'
    if (e.target.classList.contains('input-rubrica-crit') || e.target.classList.contains('input-nota-final')) {
      const selEst = tr.querySelector('.select-estado-est');
      if (selEst && (selEst.value === 'pendiente' || selEst.value === 'justificado') && e.target.value !== '') {
        selEst.value = 'presento';
        tr.className = 'nota-row estado-presento';
      }
    }

    if (e.target.classList.contains('input-rubrica-crit')) {
      let suma = 0;
      let hayValor = false;
      tr.querySelectorAll('.input-rubrica-crit').forEach((inp) => {
        if (inp.value !== '') {
          suma += Number(inp.value || 0);
          hayValor = true;
        }
      });
      const inpFinal = tr.querySelector('.input-nota-final');
      if (inpFinal) {
        inpFinal.value = hayValor ? Math.round(suma * 100) / 100 : '';
      }
    }

    actualizarContadorCambios();
  });

  // Panel de Revisión
  $('#rev-filtro-lapso').addEventListener('change', renderPanelRevision);
  $('#rev-filtro-nivel').addEventListener('change', renderPanelRevision);
  $('#rev-filtro-estado').addEventListener('change', renderPanelRevision);

  $('#tabla-revision').addEventListener('click', (e) => {
    const irId = e.target.dataset.irPlanilla;
    const aprobarId = e.target.dataset.revAprobar;
    const devolverId = e.target.dataset.revDevolver;
    if (irId) window.abrirEvaluacionEnNotas(irId);
    if (aprobarId) aprobarEvaluacion(aprobarId);
    if (devolverId) abrirModalDevolver(devolverId);
  });

  // No Presentaron / Justificados
  $('#pend-filtro-lapso').addEventListener('change', renderTabPendientes);
  $('#pend-filtro-nivel').addEventListener('change', renderTabPendientes);
  $('#pend-filtro-salon').addEventListener('change', renderTabPendientes);
  $('#pend-filtro-eval').addEventListener('change', renderTabPendientes);

  const manejarAccionPendientes = (e) => {
    const irId = e.target.dataset.irPlanilla;
    if (irId) return window.abrirEvaluacionEnNotas(irId);

    const openJust = e.target.dataset.openJust;
    if (openJust) {
      const [evId, estId] = openJust.split('|');
      return abrirModalJustificar(evId, estId);
    }

    const quitarJust = e.target.dataset.quitarJust;
    if (quitarJust) {
      const [evId, estId] = quitarJust.split('|');
      return quitarJustificacion(evId, estId);
    }
  };
  $('#tabla-sin-justificar').addEventListener('click', manejarAccionPendientes);
  $('#tabla-justificados').addEventListener('click', manejarAccionPendientes);

  // Modales de Justificar y Devolver
  $('#modal-just-close').addEventListener('click', cerrarModalJustificar);
  $('#btn-just-cancelar').addEventListener('click', cerrarModalJustificar);
  $('#modal-justificar').addEventListener('click', (e) => {
    if (e.target.id === 'modal-justificar') cerrarModalJustificar();
  });
  $('#form-justificar').addEventListener('submit', guardarJustificacionRapida);

  $('#modal-dev-close').addEventListener('click', cerrarModalDevolver);
  $('#btn-dev-cancelar').addEventListener('click', cerrarModalDevolver);
  $('#modal-devolver').addEventListener('click', (e) => {
    if (e.target.id === 'modal-devolver') cerrarModalDevolver();
  });
  $('#form-devolver').addEventListener('submit', confirmarDevolverEvaluacion);
};
