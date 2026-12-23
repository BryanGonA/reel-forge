import React, { useState } from "react";
import {
  Box,
  FolderUp,
  Loader2,
  Save,
  Sparkles,
  Trash2,
  UserPlus,
} from "lucide-react";
import type { Avatar3DConfig, BrandAvatar, BrandProfile } from "../../../shared/types.ts";
import { api } from "../../api.ts";

const ACCESSORY_OPTIONS: Array<{ id: Avatar3DConfig["accessory"]; label: string }> = [
  { id: "glasses", label: "Gafas modernas" },
  { id: "cap", label: "Gorra creativa" },
  { id: "headphones", label: "Audífonos de estudio" },
  { id: "crown", label: "Corona protagonista" },
  { id: "none", label: "Sin accesorio" },
];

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
  const [avatar3d, setAvatar3d] = useState<Avatar3DConfig>({
    skinColor: "#F2C4A2",
    hairColor: "#241916",
    outfitColor: brand.accentColor || "#E63956",
    accentColor: brand.highlightColor || "#F5C451",
    accessory: "glasses",
  });
  const [editing3dId, setEditing3dId] = useState<string | null>(null);
  const [draft3d, setDraft3d] = useState<Avatar3DConfig | null>(null);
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

  const handleUploadGlbForNew = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setBusy("upload-glb-new");
    try {
      const res = await api.uploadLocalFile({
        file,
        category: "models",
        brandSlug: brand.slug,
      });
      setAvatar3d((prev) => ({ ...prev, customGlbUrl: res.publicUrl }));
      onFeedback(`Avatar 3D .glb cargado (${file.name}).`);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleUploadGlbForExisting = async (avatar: BrandAvatar, files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setBusy(`glb-${avatar.id}`);
    try {
      const res = await api.uploadLocalFile({
        file,
        category: "models",
        brandSlug: brand.slug,
      });
      const currentCfg: Avatar3DConfig = avatar.avatar3d ?? {
        skinColor: "#F2C4A2",
        hairColor: "#241916",
        outfitColor: brand.accentColor || "#E63956",
        accentColor: brand.highlightColor || "#F5C451",
        accessory: "glasses",
      };
      const nextCfg: Avatar3DConfig = { ...currentCfg, customGlbUrl: res.publicUrl };
      const { avatar: updated } = await api.updateAvatar(avatar.id, { avatar3d: nextCfg });
      onAvatarUpdated(updated);
      if (editing3dId === avatar.id) setDraft3d(nextCfg);
      onFeedback(`Modelo 3D .glb vinculado a «${avatar.name}».`);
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
        avatar3d,
        voiceName,
      });
      onAvatarCreated(avatar);
      setName("");
      setVisualPrompt("");
      setUploadedUrl("");
      setAvatar3d((prev) => ({ ...prev, customGlbUrl: undefined }));
      onFeedback(`Avatar persistente 2D/3D «${avatar.name}» guardado en tu bóveda.`);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleSave3dConfig = async (avatar: BrandAvatar) => {
    if (!draft3d) return;
    setBusy(`save3d-${avatar.id}`);
    try {
      const { avatar: updated } = await api.updateAvatar(avatar.id, { avatar3d: draft3d });
      onAvatarUpdated(updated);
      setEditing3dId(null);
      setDraft3d(null);
      onFeedback(`Apariencia 3D de «${avatar.name}» actualizada.`);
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
          Avatares Persistentes 2D & 3D (Character Bible)
        </h1>
        <p className="mt-1 text-sm text-[var(--rf-muted)]">
          Crea el presentador o mascota de {brand.name} una sola vez: personaliza su personaje 3D animado con Lip-Sync (o sube tu propio .glb de Ready Player Me / Mixamo) y reutilízalo en Video-Historias 3D, Reels y Stories.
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
            rows={2}
            value={visualPrompt}
            onChange={(e) => setVisualPrompt(e.target.value)}
            placeholder="Descripción visual consistente (rasgos, vestuario, estilo editorial o ilustración 3D)..."
            className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-2.5 text-xs"
          />

          {/* 3D Appearance Customizer */}
          <div className="space-y-2.5 rounded-[12px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--rf-ink)]">
                <Box className="h-3.5 w-3.5 text-[var(--rf-accent)]" strokeWidth={1.75} />
                Apariencia 3D (Video-Historias)
              </span>
              {avatar3d.customGlbUrl ? (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  .glb activo
                </span>
              ) : null}
            </div>
            <div className="grid grid-cols-4 gap-2 text-[10px] font-semibold text-[var(--rf-muted)]">
              <label className="flex flex-col items-center gap-1">
                <span>Piel</span>
                <input
                  type="color"
                  value={avatar3d.skinColor}
                  onChange={(e) => setAvatar3d({ ...avatar3d, skinColor: e.target.value })}
                  className="h-7 w-full cursor-pointer rounded border border-[var(--rf-border)] bg-transparent"
                />
              </label>
              <label className="flex flex-col items-center gap-1">
                <span>Cabello</span>
                <input
                  type="color"
                  value={avatar3d.hairColor}
                  onChange={(e) => setAvatar3d({ ...avatar3d, hairColor: e.target.value })}
                  className="h-7 w-full cursor-pointer rounded border border-[var(--rf-border)] bg-transparent"
                />
              </label>
              <label className="flex flex-col items-center gap-1">
                <span>Traje</span>
                <input
                  type="color"
                  value={avatar3d.outfitColor}
                  onChange={(e) => setAvatar3d({ ...avatar3d, outfitColor: e.target.value })}
                  className="h-7 w-full cursor-pointer rounded border border-[var(--rf-border)] bg-transparent"
                />
              </label>
              <label className="flex flex-col items-center gap-1">
                <span>Acento</span>
                <input
                  type="color"
                  value={avatar3d.accentColor}
                  onChange={(e) => setAvatar3d({ ...avatar3d, accentColor: e.target.value })}
                  className="h-7 w-full cursor-pointer rounded border border-[var(--rf-border)] bg-transparent"
                />
              </label>
            </div>
            <select
              aria-label="Accesorio 3D"
              value={avatar3d.accessory}
              onChange={(e) =>
                setAvatar3d({
                  ...avatar3d,
                  accessory: e.target.value as Avatar3DConfig["accessory"],
                })
              }
              className="w-full rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface)] px-2.5 py-1.5 text-xs font-semibold"
            >
              {ACCESSORY_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  Accesorio 3D: {opt.label}
                </option>
              ))}
            </select>
            <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-dashed border-[var(--rf-border-strong)] bg-[var(--rf-surface)] py-1.5 text-[11px] font-semibold hover:border-[var(--rf-accent)]">
              <FolderUp className="h-3 w-3" strokeWidth={1.75} />
              {avatar3d.customGlbUrl ? "Avatar .glb listo ✓ (cambiar)" : "Subir avatar .glb animado (opcional)"}
              <input
                type="file"
                accept=".glb"
                className="hidden"
                onChange={(e) => void handleUploadGlbForNew(e.target.files)}
              />
            </label>
          </div>

          <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-dashed border-[var(--rf-border-strong)] bg-[var(--rf-surface-subtle)] py-2 text-xs font-semibold hover:border-[var(--rf-accent)]">
            <FolderUp className="h-3.5 w-3.5" strokeWidth={1.75} />
            {uploadedUrl ? "Foto base lista ✓ (cambiar)" : "Subir foto de referencia 2D (opcional)"}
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
                Crea tu primer personaje a la izquierda para usarlo en Video-Historias 3D, Stories y Reels.
              </p>
            </div>
          ) : (
            avatars.map((av) => {
              const cfg: Avatar3DConfig = av.avatar3d ?? {
                skinColor: "#F2C4A2",
                hairColor: "#241916",
                outfitColor: brand.accentColor || "#E63956",
                accentColor: brand.highlightColor || "#F5C451",
                accessory: "glasses",
              };
              const isEditing3d = editing3dId === av.id && draft3d;

              return (
                <div
                  key={av.id}
                  className="flex flex-col justify-between gap-3 rounded-[14px] border border-[var(--rf-border)] bg-[var(--rf-surface)] p-4"
                >
                  <div className="flex items-start gap-3">
                    {av.referenceImageUrl ? (
                      <img
                        src={av.referenceImageUrl}
                        alt={av.name}
                        className="h-14 w-14 shrink-0 rounded-full border border-[var(--rf-border)] object-cover"
                      />
                    ) : (
                      <div
                        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full font-display text-base font-bold text-white"
                        style={{ backgroundColor: cfg.outfitColor }}
                      >
                        {av.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-display text-sm font-bold">{av.name}</div>
                      <div className="text-[11px] font-semibold text-[var(--rf-muted)]">
                        {av.role} · Voz {av.voiceName}
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <span
                          className="h-3 w-3 rounded-full border border-black/15"
                          style={{ backgroundColor: cfg.skinColor }}
                          title="Color piel"
                        />
                        <span
                          className="h-3 w-3 rounded-full border border-black/15"
                          style={{ backgroundColor: cfg.hairColor }}
                          title="Color cabello"
                        />
                        <span
                          className="h-3 w-3 rounded-full border border-black/15"
                          style={{ backgroundColor: cfg.outfitColor }}
                          title="Color traje"
                        />
                        <span className="rounded-full bg-[var(--rf-ground)] px-2 py-0.5 text-[10px] font-semibold text-[var(--rf-muted)]">
                          {cfg.customGlbUrl ? "3D .glb" : `3D · ${cfg.accessory}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {isEditing3d ? (
                    <div className="space-y-2 rounded-[10px] border border-[var(--rf-border)] bg-[var(--rf-surface-subtle)] p-2.5">
                      <div className="grid grid-cols-4 gap-1.5">
                        <input
                          type="color"
                          aria-label="Color piel"
                          value={draft3d.skinColor}
                          onChange={(e) => setDraft3d({ ...draft3d, skinColor: e.target.value })}
                          className="h-6 w-full cursor-pointer rounded border border-[var(--rf-border)]"
                        />
                        <input
                          type="color"
                          aria-label="Color cabello"
                          value={draft3d.hairColor}
                          onChange={(e) => setDraft3d({ ...draft3d, hairColor: e.target.value })}
                          className="h-6 w-full cursor-pointer rounded border border-[var(--rf-border)]"
                        />
                        <input
                          type="color"
                          aria-label="Color traje"
                          value={draft3d.outfitColor}
                          onChange={(e) => setDraft3d({ ...draft3d, outfitColor: e.target.value })}
                          className="h-6 w-full cursor-pointer rounded border border-[var(--rf-border)]"
                        />
                        <input
                          type="color"
                          aria-label="Color acento"
                          value={draft3d.accentColor}
                          onChange={(e) => setDraft3d({ ...draft3d, accentColor: e.target.value })}
                          className="h-6 w-full cursor-pointer rounded border border-[var(--rf-border)]"
                        />
                      </div>
                      <select
                        value={draft3d.accessory}
                        onChange={(e) =>
                          setDraft3d({
                            ...draft3d,
                            accessory: e.target.value as Avatar3DConfig["accessory"],
                          })
                        }
                        className="w-full rounded-lg border border-[var(--rf-border)] bg-[var(--rf-surface)] px-2 py-1 text-[11px] font-semibold"
                      >
                        {ACCESSORY_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1.5">
                        <button
                          disabled={busy !== null}
                          onClick={() => void handleSave3dConfig(av)}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[var(--rf-accent)] px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          <Save className="h-3 w-3" strokeWidth={1.75} /> Guardar 3D
                        </button>
                        <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--rf-border-strong)] bg-[var(--rf-surface)] px-2 py-1 text-[10px] font-semibold">
                          .glb
                          <input
                            type="file"
                            accept=".glb"
                            className="hidden"
                            onChange={(e) => void handleUploadGlbForExisting(av, e.target.files)}
                          />
                        </label>
                      </div>
                    </div>
                  ) : null}

                  <div className="flex items-center gap-1.5">
                    <button
                      disabled={busy !== null}
                      onClick={() => void handleGeneratePortrait(av.id)}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[var(--rf-ink)] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-45"
                    >
                      {busy === `gen-${av.id}` ? (
                        <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.75} />
                      ) : (
                        <Sparkles className="h-3 w-3" strokeWidth={1.75} />
                      )}
                      Retrato IA
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editing3dId === av.id) {
                          setEditing3dId(null);
                          setDraft3d(null);
                        } else {
                          setEditing3dId(av.id);
                          setDraft3d(cfg);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--rf-border-strong)] bg-[var(--rf-surface-subtle)] px-2.5 py-1.5 text-[11px] font-semibold hover:border-[var(--rf-ink)]"
                    >
                      <Box className="h-3 w-3" strokeWidth={1.75} />
                      {isEditing3d ? "Cerrar" : "3D"}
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
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
