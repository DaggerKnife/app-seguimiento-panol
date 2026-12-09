/**
 * ============================================================================
 * APP SEGUIMIENTO DE PAÑOL (MANTELERÍA, DECORACIÓN Y LIMPIEZA)
 * BACKEND GOOGLE APPS SCRIPT (v1)
 * ============================================================================
 * Pestañas gestionadas automáticamente:
 *  - Resumen_Panol           : Dashboard operativo solo lectura
 *  - Balance_Retornables     : Balance en vivo (Total, Afuera, Lavandería, Disponibles)
 *  - Stock_Consumibles       : Balance de productos de limpieza/descartables (fórmulas SUMIFS)
 *  - Articulos               : Maestro de mantelería, decoración y retornables
 *  - Salidas                 : Préstamos y usos propios (con items_json)
 *  - Consumibles             : Maestro de limpieza y descartables
 *  - Movimientos_Consumibles : Compras/Ingresos y Usos/Salidas
 *  - Personas                : Agenda de personas
 *  - Usuarios                : Cuentas de acceso (Admin / Operador) con hash SHA-256
 * ============================================================================
 */

const TOKEN_PROPERTY_KEY = 'API_TOKEN';

const SHEET_CONFIG = {
  articulos: {
    name: 'Articulos',
    color: '#0f766e',
    headers: [
      'id',
      'codigo',
      'tag_id',
      'nombre',
      'categoria',
      'color_medida',
      'ubicacion',
      'stock_total',
      'en_lavanderia',
      'danados_baja',
      'costo_reposicion',
      'notas',
      'activo',
      'updated_at',
      'deleted',
    ],
  },
  salidas: {
    name: 'Salidas',
    color: '#1e3a8a',
    headers: [
      'id',
      'tipo',
      'fecha_salida',
      'fecha_compromiso',
      'fecha_devolucion',
      'persona_id',
      'persona_nombre',
      'evento',
      'resumen_articulos',
      'total_unidades_salida',
      'total_unidades_devueltas',
      'total_unidades_pendientes',
      'estado',
      'creado_por',
      'devuelto_por',
      'notas',
      'items_json',
      'updated_at',
      'deleted',
    ],
  },
  consumibles: {
    name: 'Consumibles',
    color: '#065f46',
    headers: [
      'id',
      'codigo',
      'tag_id',
      'nombre',
      'categoria',
      'unidad',
      'ubicacion',
      'stock_inicial',
      'stock_minimo',
      'costo_referencia',
      'notas',
      'activo',
      'updated_at',
      'deleted',
    ],
  },
  movimientos_consumibles: {
    name: 'Movimientos_Consumibles',
    color: '#9a3412',
    headers: [
      'id',
      'fecha',
      'tipo',
      'consumible_id',
      'consumible_nombre',
      'categoria',
      'cantidad_empaques',
      'contenido_por_empaque',
      'unidad_stock',
      'cantidad_stock',
      'costo_unitario',
      'total',
      'persona_id',
      'persona_nombre',
      'evento',
      'proveedor',
      'registrado_por',
      'notas',
      'updated_at',
      'deleted',
    ],
  },
  personas: {
    name: 'Personas',
    color: '#4c1d95',
    headers: ['id', 'nombre', 'relacion', 'telefono', 'notas', 'activo', 'updated_at', 'deleted'],
  },
  usuarios: {
    name: 'Usuarios',
    color: '#334155',
    headers: ['id', 'usuario', 'nombre', 'rol', 'password_hash', 'activo', 'updated_at', 'deleted'],
  },
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Mi Pañol')
    .addItem('Inicializar / Reparar pestañas', 'inicializarHojas')
    .addItem('Configurar API Token', 'configurarTokenPrompt')
    .addItem('Crear / Resetear Admin', 'crearUsuarioAdminPrompt')
    .addToUi();
}

function normalizeUsername_(u) {
  return String(u || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
}

function hashUserPassword_(username, plainPassword) {
  const norm = normalizeUsername_(username);
  const raw = 'panol_v1:' + norm + ':' + String(plainPassword || '');
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    raw,
    Utilities.Charset.UTF_8
  );
  return bytes
    .map(function (b) {
      const v = b < 0 ? b + 256 : b;
      return (v < 16 ? '0' : '') + v.toString(16);
    })
    .join('');
}

/**
 * Ejecuta esta función una vez desde el editor de Apps Script si prefieres definir
 * tu token y admin inicial por código.
 */
function configurarTokenInicial() {
  const token = 'CAMBIA_ESTE_TOKEN_POR_UNO_SEGURO_2026';
  const adminPasswordInicial = 'admin123'; // Cámbiala luego desde la app en Ajustes
  PropertiesService.getScriptProperties().setProperty(TOKEN_PROPERTY_KEY, token);
  inicializarHojas();
  ensureDefaultAdmin_('admin', 'Administrador', adminPasswordInicial);
  Logger.log('Token configurado, pestañas listas y usuario admin verificado.');
}

function crearUsuarioAdminPrompt() {
  const ui = SpreadsheetApp.getUi();
  const userResp = ui.prompt('Usuario Admin', 'Nombre de usuario (ej. admin):', ui.ButtonSet.OK_CANCEL);
  if (userResp.getSelectedButton() !== ui.Button.OK) return;
  const passResp = ui.prompt('Contraseña Admin', 'Ingresa la contraseña (mín. 4 caracteres):', ui.ButtonSet.OK_CANCEL);
  if (passResp.getSelectedButton() !== ui.Button.OK) return;
  const u = normalizeUsername_(userResp.getResponseText());
  const p = passResp.getResponseText().trim();
  if (!u || p.length < 4) {
    ui.alert('Usuario inválido o contraseña muy corta (mín. 4 caracteres).');
    return;
  }
  inicializarHojas();
  const now = new Date().toISOString();
  const existing = readEntityRows_('usuarios').filter(function (row) {
    return normalizeUsername_(row.usuario) === u && !isTruthy_(row.deleted);
  });
  const id = existing.length > 0 ? existing[0].id : Utilities.getUuid();
  upsertEntityRows_('usuarios', [
    {
      id: id,
      usuario: u,
      nombre: existing.length > 0 ? existing[0].nombre : 'Administrador',
      rol: 'Admin',
      password_hash: hashUserPassword_(u, p),
      activo: true,
      updated_at: now,
      deleted: false,
    },
  ]);
  ui.alert('Usuario Admin "@' + u + '" guardado correctamente.');
}

function ensureDefaultAdmin_(usuario, nombre, plainPassword) {
  const existing = readEntityRows_('usuarios').filter(function (u) {
    return !isTruthy_(u.deleted);
  });
  if (existing.length > 0) return;
  const norm = normalizeUsername_(usuario);
  const now = new Date().toISOString();
  upsertEntityRows_('usuarios', [
    {
      id: Utilities.getUuid(),
      usuario: norm,
      nombre: nombre || 'Administrador',
      rol: 'Admin',
      password_hash: hashUserPassword_(norm, plainPassword),
      activo: true,
      updated_at: now,
      deleted: false,
    },
  ]);
}

function configurarTokenPrompt() {
  const ui = SpreadsheetApp.getUi();
  const resp = ui.prompt(
    'Configurar API Token',
    'Ingresa un token secreto (el mismo que pondrás en la app Mi Pañol → Ajustes):',
    ui.ButtonSet.OK_CANCEL
  );
  if (resp.getSelectedButton() === ui.Button.OK) {
    const token = resp.getResponseText().trim();
    if (token) {
      PropertiesService.getScriptProperties().setProperty(TOKEN_PROPERTY_KEY, token);
      inicializarHojas();
      ui.alert('Token guardado y pestañas inicializadas correctamente.');
    }
  }
}

function getExpectedToken_() {
  return (PropertiesService.getScriptProperties().getProperty(TOKEN_PROPERTY_KEY) || '').trim();
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function doGet() {
  return jsonResponse_({
    ok: true,
    service: 'App Seguimiento de Pañol API',
    serverTime: new Date().toISOString(),
  });
}

function doPost(e) {
  try {
    const rawBody = (e && e.postData && e.postData.contents) || '{}';
    const body = JSON.parse(rawBody);
    const expectedToken = getExpectedToken_();

    if (!expectedToken) {
      return jsonResponse_({
        ok: false,
        error: 'No hay API_TOKEN configurado en Script Properties. Ejecuta configurarTokenInicial.',
      });
    }

    if (!body.token || String(body.token).trim() !== expectedToken) {
      return jsonResponse_({ ok: false, error: 'Token inválido.' });
    }

    if (body.action === 'ping') {
      inicializarHojas();
      return jsonResponse_({ ok: true, serverTime: new Date().toISOString() });
    }

    if (body.action === 'login') {
      inicializarHojas();
      const targetUser = normalizeUsername_(body.usuario);
      const targetHash = String(body.password_hash || '').trim();
      if (!targetUser || !targetHash) {
        return jsonResponse_({ ok: false, error: 'Ingresa usuario y contraseña.' });
      }
      const users = readEntityRows_('usuarios');
      const match = users.filter(function (u) {
        return !isTruthy_(u.deleted) && normalizeUsername_(u.usuario) === targetUser;
      })[0];

      if (!match) {
        return jsonResponse_({ ok: false, error: 'Usuario no registrado en Google Sheets.' });
      }
      if (!isTruthy_(match.activo)) {
        return jsonResponse_({ ok: false, error: 'Tu usuario está desactivado.' });
      }
      if (String(match.password_hash || '').trim() !== targetHash) {
        return jsonResponse_({ ok: false, error: 'Contraseña incorrecta.' });
      }
      return jsonResponse_({
        ok: true,
        serverTime: new Date().toISOString(),
        user: match,
      });
    }

    if (body.action === 'sync') {
      const lock = LockService.getScriptLock();
      lock.waitLock(25000);
      try {
        inicializarHojas();
        const changes = body.changes || {};
        upsertEntityRows_('articulos', changes.articulos || []);
        upsertEntityRows_('salidas', changes.salidas || []);
        upsertEntityRows_('consumibles', changes.consumibles || []);
        upsertEntityRows_('movimientos_consumibles', changes.movimientos_consumibles || []);
        upsertEntityRows_('personas', changes.personas || []);
        upsertEntityRows_('usuarios', changes.usuarios || []);

        const data = {
          articulos: readEntityRows_('articulos'),
          salidas: readEntityRows_('salidas'),
          consumibles: readEntityRows_('consumibles'),
          movimientos_consumibles: readEntityRows_('movimientos_consumibles'),
          personas: readEntityRows_('personas'),
          usuarios: readEntityRows_('usuarios'),
        };

        rebuildDerivedDashboards_(data);

        return jsonResponse_({
          ok: true,
          serverTime: new Date().toISOString(),
          data: data,
        });
      } finally {
        lock.releaseLock();
      }
    }

    return jsonResponse_({ ok: false, error: 'Acción no reconocida: ' + body.action });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

function inicializarHojas() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  ensureSheetWithHeaders_(ss, 'Resumen_Panol', '#0f172a', ['Indicador', 'Valor', 'Detalle']);
  ensureSheetWithHeaders_(ss, 'Balance_Retornables', '#0d9488', [
    'Código',
    'Artículo',
    'Categoría',
    'Color / Medida',
    'Ubicación',
    'Stock Total',
    'Afuera (Por Volver)',
    'En Lavandería',
    'Disponibles',
    'Bajas Hist.',
  ]);
  ensureSheetWithHeaders_(ss, 'Stock_Consumibles', '#047857', [
    'Código',
    'Consumible',
    'Categoría',
    'Unidad',
    'Stock Inicial',
    'Ingresos (+)',
    'Usos (-)',
    'Stock Actual',
    'Stock Mínimo',
    'Estado',
  ]);

  Object.keys(SHEET_CONFIG).forEach(function (key) {
    const cfg = SHEET_CONFIG[key];
    ensureSheetWithHeaders_(ss, cfg.name, cfg.color, cfg.headers);
  });
}

function ensureSheetWithHeaders_(ss, name, tabColor, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  sheet.setTabColor(tabColor);

  const lastCol = Math.max(sheet.getLastColumn(), headers.length);
  const existingHeaders =
    sheet.getLastRow() >= 1 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];

  const needsHeaderWrite =
    existingHeaders.length < headers.length ||
    headers.some(function (h, idx) {
      return String(existingHeaders[idx] || '').trim() !== h;
    });

  if (needsHeaderWrite) {
    const headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setValues([headers]);
    headerRange
      .setFontWeight('bold')
      .setBackground('#0f172a')
      .setFontColor('#ffffff')
      .setHorizontalAlignment('left');
    sheet.setFrozenRows(1);
  }

  return sheet;
}

function toSheetValue_(key, rec) {
  if (key === 'items_json') {
    if (Array.isArray(rec.items)) return JSON.stringify(rec.items);
    if (typeof rec.items_json === 'string') return rec.items_json;
    return '[]';
  }
  const val = rec[key];
  if (val === undefined || val === null) return '';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  return val;
}

function upsertEntityRows_(entityKey, records) {
  if (!records || !records.length) return;
  const cfg = SHEET_CONFIG[entityKey];
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureSheetWithHeaders_(ss, cfg.name, cfg.color, cfg.headers);

  const lastRow = sheet.getLastRow();
  const headers = cfg.headers;
  const idIdx = headers.indexOf('id');
  const updatedIdx = headers.indexOf('updated_at');

  const rowMap = {};
  let existingData = [];
  if (lastRow > 1) {
    existingData = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
    for (let i = 0; i < existingData.length; i++) {
      const rowId = String(existingData[i][idIdx] || '').trim();
      if (rowId) {
        rowMap[rowId] = {
          rowNumber: i + 2,
          updatedAt: String(existingData[i][updatedIdx] || ''),
        };
      }
    }
  }

  const rowsToAppend = [];
  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    if (!rec || !rec.id) continue;
    const recId = String(rec.id).trim();
    const recUpdated = String(rec.updated_at || new Date().toISOString());
    const rowValues = headers.map(function (h) {
      return toSheetValue_(h, rec);
    });

    const existing = rowMap[recId];
    if (existing) {
      if (!existing.updatedAt || recUpdated >= existing.updatedAt) {
        sheet.getRange(existing.rowNumber, 1, 1, headers.length).setValues([rowValues]);
        existing.updatedAt = recUpdated;
      }
    } else {
      rowsToAppend.push(rowValues);
      rowMap[recId] = { rowNumber: -1, updatedAt: recUpdated };
    }
  }

  if (rowsToAppend.length > 0) {
    sheet
      .getRange(sheet.getLastRow() + 1, 1, rowsToAppend.length, headers.length)
      .setValues(rowsToAppend);
  }
}

function readEntityRows_(entityKey) {
  const cfg = SHEET_CONFIG[entityKey];
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureSheetWithHeaders_(ss, cfg.name, cfg.color, cfg.headers);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const headers = cfg.headers;
  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  const out = [];

  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      const h = headers[j];
      let val = row[j];
      if (val instanceof Date) {
        val = Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      }
      obj[h] = val;
    }
    if (entityKey === 'salidas') {
      try {
        obj.items = JSON.parse(String(obj.items_json || '[]'));
      } catch (e) {
        obj.items = [];
      }
    }
    if (String(obj.id || '').trim()) {
      out.push(obj);
    }
  }
  return out;
}

function isTruthy_(val) {
  return val === true || val === 'TRUE' || val === 'true' || val === 1 || val === '1';
}

function rebuildDerivedDashboards_(data) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const todayStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');

  const activeArticulos = (data.articulos || []).filter(function (a) {
    return !isTruthy_(a.deleted);
  });
  const activeSalidas = (data.salidas || []).filter(function (s) {
    return !isTruthy_(s.deleted);
  });
  const activeConsumibles = (data.consumibles || []).filter(function (c) {
    return !isTruthy_(c.deleted);
  });
  const activeMovs = (data.movimientos_consumibles || []).filter(function (m) {
    return !isTruthy_(m.deleted);
  });

  // 1. Calcular unidades afuera por artículo desde Salidas activas
  const afueraMap = {};
  let salidasActivasCount = 0;
  let salidasAtrasadasCount = 0;
  let totalUnidadesAfuera = 0;

  activeSalidas.forEach(function (s) {
    if (s.estado === 'Devuelto' || s.estado === 'Cancelado') return;
    salidasActivasCount++;
    if (s.fecha_compromiso && String(s.fecha_compromiso) < todayStr) {
      salidasAtrasadasCount++;
    }
    const items = Array.isArray(s.items) ? s.items : [];
    items.forEach(function (it) {
      const pend = Math.max(
        0,
        (Number(it.cantidad_salida) || 0) -
          (Number(it.devuelto_ok) || 0) -
          (Number(it.devuelto_lavanderia) || 0) -
          (Number(it.perdido_danado) || 0)
      );
      if (pend > 0) {
        afueraMap[it.articulo_id] = (afueraMap[it.articulo_id] || 0) + pend;
        totalUnidadesAfuera += pend;
      }
    });
  });

  // 2. Actualizar Balance_Retornables
  const balSheet = ss.getSheetByName('Balance_Retornables');
  if (balSheet) {
    if (balSheet.getLastRow() > 1) {
      balSheet.getRange(2, 1, balSheet.getLastRow() - 1, 10).clearContent();
    }
    let totalStockUnidades = 0;
    let totalLavanderia = 0;

    const balRows = activeArticulos.map(function (a) {
      const stockTotal = Math.max(0, Number(a.stock_total) || 0);
      const enLav = Math.max(0, Number(a.en_lavanderia) || 0);
      const afuera = afueraMap[a.id] || 0;
      const disp = Math.max(0, stockTotal - afuera - enLav);
      totalStockUnidades += stockTotal;
      totalLavanderia += enLav;
      return [
        a.codigo || '',
        a.nombre || '',
        a.categoria || '',
        a.color_medida || '',
        a.ubicacion || '',
        stockTotal,
        afuera,
        enLav,
        disp,
        Number(a.danados_baja) || 0,
      ];
    });

    if (balRows.length > 0) {
      balSheet.getRange(2, 1, balRows.length, 10).setValues(balRows);
    }

    // 3. Actualizar Stock_Consumibles
    const stockSheet = ss.getSheetByName('Stock_Consumibles');
    let bajosCount = 0;
    if (stockSheet) {
      if (stockSheet.getLastRow() > 1) {
        stockSheet.getRange(2, 1, stockSheet.getLastRow() - 1, 10).clearContent();
      }
      const ingMap = {};
      const usoMap = {};
      let gastoConsumibles = 0;

      activeMovs.forEach(function (m) {
        const qty = Number(m.cantidad_stock) || 0;
        if (m.tipo === 'Ingreso') {
          ingMap[m.consumible_id] = (ingMap[m.consumible_id] || 0) + qty;
          gastoConsumibles += Number(m.total) || 0;
        } else {
          usoMap[m.consumible_id] = (usoMap[m.consumible_id] || 0) + qty;
        }
      });

      const consRows = activeConsumibles.map(function (c) {
        const ini = Number(c.stock_inicial) || 0;
        const ing = ingMap[c.id] || 0;
        const uso = usoMap[c.id] || 0;
        const actual = Math.round((ini + ing - uso) * 1000) / 1000;
        const min = Number(c.stock_minimo) || 0;
        let estado = 'OK';
        if (actual <= 0) {
          estado = 'AGOTADO';
          bajosCount++;
        } else if (min > 0 && actual <= min) {
          estado = 'STOCK BAJO';
          bajosCount++;
        }
        return [
          c.codigo || '',
          c.nombre || '',
          c.categoria || '',
          c.unidad || 'unid',
          ini,
          ing,
          uso,
          actual,
          min,
          estado,
        ];
      });

      if (consRows.length > 0) {
        stockSheet.getRange(2, 1, consRows.length, 10).setValues(consRows);
      }

      // 4. Actualizar Resumen_Panol
      const resSheet = ss.getSheetByName('Resumen_Panol');
      if (resSheet) {
        if (resSheet.getLastRow() > 1) {
          resSheet.getRange(2, 1, resSheet.getLastRow() - 1, 3).clearContent();
        }
        const summaryRows = [
          ['Última actualización', new Date().toLocaleString('es-CL'), 'Sincronizado desde Mi Pañol'],
          ['Catálogo retornables (tipos)', activeArticulos.length, 'Mantelería, decoración y otros'],
          ['Unidades totales en inventario', totalStockUnidades, 'Suma de stock total útil'],
          ['Unidades afuera (por volver)', totalUnidadesAfuera, salidasActivasCount + ' salidas activas'],
          ['Salidas atrasadas', salidasAtrasadasCount, 'Con fecha compromiso vencida'],
          ['Unidades en lavandería / revisión', totalLavanderia, 'Pendientes de liberar a disponible'],
          ['Consumibles con stock bajo/agotado', bajosCount, 'Revisar pestaña Stock_Consumibles'],
          ['Gasto acumulado en consumibles', gastoConsumibles, 'Suma de ingresos/compras'],
        ];
        resSheet.getRange(2, 1, summaryRows.length, 3).setValues(summaryRows);
      }
    }
  }
}
