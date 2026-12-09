import { useEffect, useState } from 'react';
import { saveUsuario } from '../db/database';
import type { RolUsuario, Usuario } from '../types/models';
import { ModalSheet } from './ModalSheet';

interface UsuarioModalProps {
  open: boolean;
  editing: Usuario | null;
  selfPasswordOnly?: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function UsuarioModal({
  open,
  editing,
  selfPasswordOnly = false,
  onClose,
  onSaved,
}: UsuarioModalProps) {
  const [usuario, setUsuario] = useState('');
  const [nombre, setNombre] = useState('');
  const [rol, setRol] = useState<RolUsuario>('Operador');
  const [password, setPassword] = useState('');
  const [activo, setActivo] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setPassword('');
    if (editing) {
      setUsuario(editing.usuario);
      setNombre(editing.nombre);
      setRol(editing.rol);
      setActivo(editing.activo);
    } else {
      setUsuario('');
      setNombre('');
      setRol('Operador');
      setActivo(true);
    }
  }, [open, editing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if ((!editing || selfPasswordOnly) && password.trim().length < 4) {
      setErrorMsg('La contraseña debe tener al menos 4 caracteres.');
      return;
    }
    if (password.trim() && password.trim().length < 4) {
      setErrorMsg('La nueva contraseña debe tener al menos 4 caracteres.');
      return;
    }

    setSaving(true);
    try {
      await saveUsuario({
        id: editing?.id,
        usuario: selfPasswordOnly && editing ? editing.usuario : usuario,
        nombre: selfPasswordOnly && editing ? editing.nombre : nombre,
        rol: selfPasswordOnly && editing ? editing.rol : rol,
        plainPassword: password.trim() || undefined,
        activo: selfPasswordOnly && editing ? editing.activo : activo,
      });
      onSaved(
        selfPasswordOnly
          ? 'Contraseña actualizada.'
          : editing
            ? 'Usuario actualizado.'
            : 'Usuario creado correctamente.'
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el usuario.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      title={
        selfPasswordOnly
          ? 'Cambiar mi contraseña'
          : editing
            ? `Editar usuario (@${editing.usuario})`
            : 'Nuevo usuario'
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {!selfPasswordOnly && (
          <>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nombre visible *
              </label>
              <input
                type="text"
                required
                placeholder="Ej. Camila"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-teal-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Usuario (login) *
                </label>
                <input
                  type="text"
                  required
                  disabled={Boolean(editing)}
                  placeholder="Ej. camila"
                  value={usuario}
                  onChange={(e) => setUsuario(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm lowercase outline-none focus:border-teal-500 disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Rol *</label>
                <select
                  value={rol}
                  onChange={(e) => setRol(e.target.value as RolUsuario)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-500"
                >
                  <option value="Operador">Operador</option>
                  <option value="Admin">Admin</option>
                </select>
              </div>
            </div>

            <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
              {rol === 'Admin'
                ? 'Admin: control total (usuarios, configuración Google Sheets, eliminar registros y catálogo).'
                : 'Operador: puede registrar préstamos, devoluciones, lavandería y uso/compra de consumibles, sin eliminar registros ni cambiar ajustes.'}
            </p>
          </>
        )}

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            {selfPasswordOnly
              ? 'Nueva contraseña *'
              : editing
                ? 'Nueva contraseña (dejar vacío para no cambiar)'
                : 'Contraseña *'}
          </label>
          <input
            type="password"
            required={!editing || selfPasswordOnly}
            minLength={4}
            placeholder="Mínimo 4 caracteres"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-teal-500"
          />
        </div>

        {editing && !selfPasswordOnly && (
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={activo}
              onChange={(e) => setActivo(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            Usuario activo (puede iniciar sesión)
          </label>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {errorMsg}
          </div>
        )}

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-600"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 rounded-xl bg-teal-600 py-2.5 text-sm font-semibold text-white shadow-sm active:scale-[0.98] disabled:opacity-60"
          >
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
