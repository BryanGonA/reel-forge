import React, { useState } from "react";
import {
  FolderUp,
  Loader2,
  Sparkles,
  Trash2,
  UserPlus,
} from "lucide-react";
import type { BrandAvatar, BrandProfile } from "../../../shared/types.ts";
import { api } from "../../api.ts";

interface AvatarVaultViewProps {
  brand: BrandProfile;
  avatars: BrandAvatar[];
  onAvatarCreated: (avatar: BrandAvatar) => void;
  onAvatarUpdated: (avatar: BrandAvatar) => void;
  onAvatarDeleted: (avatarId: string) => void;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AvatarVaultView: React.FC<AvatarVaultViewProps> = ({
  brand,
  avatars,
  onAvatarCreated,
  onAvatarUpdated,
  onAvatarDeleted,
  onFeedback,
  onError,
}) => {
  const [name, setName] = useState("");
  const [role, setRole] = useState("Presentadora oficial");
  const [visualPrompt, setVisualPrompt] = useState("");
  const [voiceName, setVoiceName] = useState("Zephyr");
  const [uploadedUrl, setUploadedUrl] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const handleUploadPhoto = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setBusy("upload");
    try {
      const res = await api.uploadLocalFile({
        file,
        category: "avatars",
        brandSlug: brand.slug,
      });
      setUploadedUrl(res.publicUrl);
      onFeedback("Foto base del personaje cargada.");
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleCreate = async () => {
    if (!name.trim()) return;
    setBusy("create");
    try {
      const { avatar } = await api.createAvatar({
        brandId: brand.id,
        name: name.trim(),
        role: role.trim() || "Presentador",
        visualPrompt: visualPrompt.trim(),
        referenceImageUrl: uploadedUrl,
        voiceName,
      });
      onAvatarCreated(avatar);
      setName("");
      setVisualPrompt("");
      setUploadedUrl("");
      onFeedback(`Avatar persistente «${avatar.name}» guardado en tu bóveda.`);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleGeneratePortrait = async (avatarId: string) => {
    setBusy(`gen-${avatarId}`);
    try {
      const res = await api.generateAvatarImage(avatarId);
      onAvatarUpdated(res.avatar);
      onFeedback(res.message);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async (avatarId: string) => {
    setBusy(`del-${avatarId}`);
    try {
      await api.deleteAvatar(avatarId);
      onAvatarDeleted(avatarId);
      onFeedback("Avatar eliminado.");
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[var(--rf-ink)]">
          Avatares Persistentes (Character Bible)
        </h1>
        <p className="mt-1 text-sm text-[var(--rf-muted)]">
          Crea el presentador o mascota de {brand.name} una sola vez (subiendo tu foto o generándolo con Nano Banana 3) y reutilízalo en tus Reels, Historias y Packs Express.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Create Avatar Form */}
        <div className="space-y-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-5 lg:col-span-5">
          <h2 className="font-display text-sm font-bold">Nuevo personaje de marca</h2>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nombre (ej. Sofi, Mascota Sticker...)"
            className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-3 py-2 text-xs font-semibold"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Rol (ej. Host, Experta)"
              className="rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-3 py-2 text-xs"
            />
            <select
              aria-label="Voz del avatar"
              value={voiceName}
              onChange={(e) => setVoiceName(e.target.value)}
              className="rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] px-2.5 py-2 text-xs font-semibold"
            >
              {["Zephyr", "Kore", "Leda", "Puck", "Aoede", "Fenrir"].map((v) => (
                <option key={v} value={v}>
                  Voz: {v}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={3}
            value={visualPrompt}
            onChange={(e) => setVisualPrompt(e.target.value)}
            placeholder="Descripción visual consistente (rasgos, vestuario, estilo editorial o ilustración 3D)..."
            className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-2.5 text-xs"
          />

          <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-dashed border-[var(--rf-border-strong)] bg-[var(--rf-surface-subtle)] py-2 text-xs font-semibold hover:border-[var(--rf-accent)]">
            <FolderUp className="h-3.5 w-3.5" strokeWidth={1.75} />
            {uploadedUrl ? "Foto base lista ✓ (cambiar)" : "Subir foto de referencia (opcional)"}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void handleUploadPhoto(e.target.files)}
            />
          </label>

          <button
            disabled={busy !== null || !name.trim()}
            onClick={handleCreate}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--rf-accent)] px-4 py-2.5 text-xs font-bold text-white hover:bg-[var(--rf-accent-hover)] disabled:opacity-45"
          >
            {busy === "create" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} />
            ) : (
              <UserPlus className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
            Guardar personaje persistente
          </button>
        </div>

        {/* Saved Avatars Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
          {avatars.length === 0 ? (
            <div className="col-span-2 flex flex-col items-center justify-center rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-10 text-center">
              <p className="font-display text-sm font-bold text-[var(--rf-ink)]">
                Aún no tienes avatares para {brand.name}
              </p>
              <p className="mt-1 max-w-xs text-xs text-[var(--rf-muted)]">
                Crea tu primer personaje a la izquierda para usarlo como presentador consistente en Historias y Reels.
              </p>
            </div>
          ) : (
            avatars.map((av) => (
              <div
                key={av.id}
                className="flex flex-col justify-between gap-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4"
              >
                <div className="flex items-start gap-3">
                  {av.referenceImageUrl ? (
                    <img
                      src={av.referenceImageUrl}
                      alt={av.name}
                      className="h-16 w-16 shrink-0 rounded-full border border-[var(--rf-border)] object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[var(--rf-stage)] font-display text-lg font-bold text-[var(--rf-ink)]">
                      {av.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-sm font-bold">{av.name}</div>
                    <div className="text-[11px] font-semibold text-[var(--rf-muted)]">
                      {av.role} · Voz {av.voiceName}
                    </div>
                    {av.visualPrompt ? (
                      <p className="mt-1 line-clamp-2 text-[11px] text-[var(--rf-muted)]">
                        {av.visualPrompt}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    disabled={busy !== null}
                    onClick={() => void handleGeneratePortrait(av.id)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--rf-ink)] px-3 py-1.5 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-45"
                  >
                    {busy === `gen-${av.id}` ? (
                      <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
                    ) : (
                      <Sparkles className="h-3 w-3" strokeWidth={1.75} />
                    )}
                    Generar retrato IA
                  </button>
                  <button
                    disabled={busy !== null}
                    onClick={() => void handleDelete(av.id)}
                    aria-label={`Eliminar ${av.name}`}
                    className="rounded-full border border-[var(--rf-border)] p-1.5 text-[var(--rf-muted)] hover:border-rose-500 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
