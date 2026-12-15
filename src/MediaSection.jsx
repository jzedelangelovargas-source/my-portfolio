import { useEffect, useState } from "react";
import { supabase, supabaseReady } from "./supabase.js";
import {
  academicPeriods,
  getMediaForPeriod,
  isConfiguredOwner,
  isAcademicPeriod,
} from "./mediaPeriods.js";
import {
  isAdminModePreferred,
  saveAdminModePreference,
} from "./adminModePreference.js";
import { formatFileSize, getSupportedContentType } from "./mediaFiles.js";

const bucketName = "portfolio-media";
const maximumFileSize = 50 * 1024 * 1024;
const adminUid = import.meta.env.VITE_SUPABASE_ADMIN_UID;

function MediaSection({
  isLight,
  cardStyle,
  mutedText,
  secondaryButton,
  sectionAlt,
}) {
  const [media, setMedia] = useState([]);
  const [mediaLoading, setMediaLoading] = useState(true);
  const [mediaRevision, setMediaRevision] = useState(0);
  const [mediaError, setMediaError] = useState("");
  const [adminModeEnabled, setAdminModeEnabled] = useState(false);
  const [signInPanelOpen, setSignInPanelOpen] = useState(
    () => new URLSearchParams(window.location.search).get("media-admin") === "1"
  );
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [managerMessage, setManagerMessage] = useState("");
  const [uploading, setUploading] = useState(false);
  const [selectedUploadFile, setSelectedUploadFile] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [lightboxItem, setLightboxItem] = useState(null);
  const [imageZoom, setImageZoom] = useState(1);
  const [imageOffset, setImageOffset] = useState({ x: 0, y: 0 });
  const [dragStart, setDragStart] = useState(null);

  const isAdmin = isConfiguredOwner(user, adminUid);
  const managerPanelOpen =
    (isAdmin && (adminModeEnabled || recoveryMode)) ||
    (signInPanelOpen && !isAdmin);

  useEffect(() => {
    if (!supabaseReady) {
      return undefined;
    }

    let active = true;

    async function loadMedia() {
      const { data, error } = await supabase
        .from("media")
        .select("*")
        .order("created_at", { ascending: false });

      if (!active) {
        return;
      }

      if (error) {
        setMediaError(`Hindi ma-load ang media: ${error.message}`);
      } else {
        setMedia(data || []);
        setMediaError("");
      }
      setMediaLoading(false);
    }

    void loadMedia();
    return () => {
      active = false;
    };
  }, [mediaRevision]);

  useEffect(() => {
    if (!supabaseReady) {
      return undefined;
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        setRecoveryMode(true);
        setSignInPanelOpen(false);
      }
      if (event === "SIGNED_OUT") {
        setAdminModeEnabled(false);
        saveAdminModePreference(adminUid, false);
        setSignInPanelOpen(false);
      }
      if (
        (event === "INITIAL_SESSION" || event === "SIGNED_IN") &&
        session?.user?.id === adminUid
      ) {
        setAdminModeEnabled(isAdminModePreferred(session.user.id));
        setSignInPanelOpen(false);
      }
      setUser(session?.user || null);
      setAuthLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!lightboxItem) {
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setLightboxItem(null);
      }
      if (event.key === "+" || event.key === "=") {
        setImageZoom((current) => Math.min(5, current + 0.25));
      }
      if (event.key === "-") {
        setImageZoom((current) => Math.max(1, current - 0.25));
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [lightboxItem]);

  async function handleSignIn(event) {
    event.preventDefault();
    setManagerMessage("");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      const helpText =
        error.message === "Invalid login credentials"
          ? "Hindi pa valid ang Supabase password. Kung hindi pa na-accept ang invitation, buksan muna ang invite email. Pagkatapos, gamitin ang Forgot password / set password."
          : error.message;
      setManagerMessage(`Hindi makapag-sign in: ${helpText}`);
      return;
    }

    setPassword("");
  }

  async function handlePasswordRecoveryRequest() {
    setManagerMessage("");
    if (!email.trim()) {
      setManagerMessage("Ilagay muna ang admin email para makapagpadala ng password setup link.");
      return;
    }

    const recoveryUrl = new URL(window.location.href);
    recoveryUrl.searchParams.set("media-admin", "1");
    recoveryUrl.hash = "";
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: recoveryUrl.toString(),
    });

    if (error) {
      setManagerMessage(`Hindi naipadala ang password setup link: ${error.message}`);
      return;
    }

    setManagerMessage(
      "Kung confirmed na ang account, may password setup link na ipinadala sa email mo. Tingnan din ang spam folder."
    );
  }

  async function handlePasswordUpdate(event) {
    event.preventDefault();
    setManagerMessage("");

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      setManagerMessage(`Hindi na-update ang password: ${error.message}`);
      return;
    }

    setRecoveryMode(false);
    setNewPassword("");
    setManagerMessage("Na-set na ang Supabase password mo.");
  }

  async function handleSignOut() {
    setManagerMessage("");
    const { error } = await supabase.auth.signOut();
    if (error) {
      setManagerMessage(`Hindi makapag-sign out: ${error.message}`);
    }
  }

  async function handleUpload(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const file = formData.get("file");
    const title = String(formData.get("title") || "").trim();
    const academicPeriod = String(formData.get("academic_period") || "");

    if (!(file instanceof File) || file.size === 0) {
      setManagerMessage("Pumili muna ng file na ia-upload.");
      return;
    }

    if (!isAcademicPeriod(academicPeriod)) {
      setManagerMessage("Pumili ng academic period para sa file.");
      return;
    }

    const contentType = getSupportedContentType(file);
    if (!contentType) {
      setManagerMessage(
        "Images, videos, PDF, text, Office documents, at ZIP files lang ang supported."
      );
      return;
    }

    if (file.size > maximumFileSize) {
      setManagerMessage("Maximum file size ay 50 MB sa free storage plan.");
      return;
    }

    if (!isAdmin) {
      setManagerMessage("Walang permission ang account na ito para mag-upload.");
      return;
    }

    setUploading(true);
    setManagerMessage("");

    const safeName = file.name.replace(/[^\w.-]+/g, "-");
    const storagePath = `${user.id}/${Date.now()}-${safeName}`;
    const bucket = supabase.storage.from(bucketName);
    let uploaded = false;

    try {
      const { error: uploadError } = await bucket.upload(storagePath, file, {
        cacheControl: "3600",
        contentType,
        upsert: false,
      });

      if (uploadError) {
        throw uploadError;
      }
      uploaded = true;

      const { data } = bucket.getPublicUrl(storagePath);
      const { error: recordError } = await supabase.from("media").insert({
        title,
        description: String(formData.get("description") || "").trim(),
        category: String(formData.get("category") || "achievement"),
        academic_period: academicPeriod,
        content_type: contentType,
        file_name: file.name,
        storage_path: storagePath,
        url: data.publicUrl,
        owner_uid: user.id,
      });

      if (recordError) {
        throw recordError;
      }

      form.reset();
      setSelectedUploadFile(null);
      setMediaRevision((revision) => revision + 1);
      setManagerMessage("Na-upload na ang file.");
    } catch (error) {
      let detail = error.message;
      if (uploaded) {
        const { error: cleanupError } = await bucket.remove([storagePath]);
        if (cleanupError) {
          detail = `${detail} Hindi rin na-clean up ang uploaded file: ${cleanupError.message}`;
        }
      }
      setManagerMessage(`Hindi na-upload ang file: ${detail}`);
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(item) {
    if (!isAdmin) {
      setManagerMessage("Walang permission ang account na ito para mag-delete.");
      return;
    }

    if (!window.confirm(`Burahin ang "${item.title}"?`)) {
      return;
    }

    setManagerMessage("");
    const bucket = supabase.storage.from(bucketName);
    const { error: recordError } = await supabase
      .from("media")
      .delete()
      .eq("id", item.id)
      .select("id")
      .single();

    if (recordError) {
      setManagerMessage(`Hindi nabura ang file record: ${recordError.message}`);
      return;
    }

    const { error: storageError } = await bucket.remove([item.storage_path]);
    setMediaRevision((revision) => revision + 1);
    setManagerMessage(
      storageError
        ? `Nabura ang record pero naiwan ang file sa storage: ${storageError.message}`
        : "Nabura na ang file."
    );
  }

  async function handleSaveEdit(event, item) {
    event.preventDefault();
    if (!isAdmin) {
      setManagerMessage("Walang permission ang account na ito para mag-edit.");
      return;
    }

    const formData = new FormData(event.currentTarget);
    const file = formData.get("file");
    const title = String(formData.get("title") || "").trim();
    const academicPeriod = String(formData.get("academic_period") || "");
    const hasReplacement = file instanceof File && file.size > 0;

    if (!title || !isAcademicPeriod(academicPeriod)) {
      setManagerMessage("Ilagay ang title at pumili ng academic period.");
      return;
    }

    const replacementContentType = hasReplacement
      ? getSupportedContentType(file)
      : "";
    if (hasReplacement && !replacementContentType) {
      setManagerMessage(
        "Images, videos, PDF, text, Office documents, at ZIP files lang ang supported."
      );
      return;
    }

    if (hasReplacement && file.size > maximumFileSize) {
      setManagerMessage("Maximum file size ay 50 MB sa free storage plan.");
      return;
    }

    setUploading(true);
    setManagerMessage("");
    const bucket = supabase.storage.from(bucketName);
    let replacementPath = "";
    let replacementUploaded = false;

    try {
      let replacementDetails = {};
      if (hasReplacement) {
        const safeName = file.name.replace(/[^\w.-]+/g, "-");
        replacementPath = `${user.id}/${Date.now()}-${safeName}`;
        const { error: uploadError } = await bucket.upload(
          replacementPath,
          file,
          {
            cacheControl: "3600",
            contentType: replacementContentType,
            upsert: false,
          }
        );
        if (uploadError) {
          throw uploadError;
        }
        replacementUploaded = true;

        const { data } = bucket.getPublicUrl(replacementPath);
        replacementDetails = {
          content_type: replacementContentType,
          file_name: file.name,
          storage_path: replacementPath,
          url: data.publicUrl,
        };
      }

      const { error: recordError } = await supabase
        .from("media")
        .update({
          title,
          description: String(formData.get("description") || "").trim(),
          category: String(formData.get("category") || "achievement"),
          academic_period: academicPeriod,
          ...replacementDetails,
        })
        .eq("id", item.id)
        .select("id")
        .single();

      if (recordError) {
        throw recordError;
      }

      let oldFileMessage = "";
      if (replacementUploaded) {
        const { error: removeError } = await bucket.remove([item.storage_path]);
        if (removeError) {
          oldFileMessage = ` Hindi nabura ang lumang file sa storage: ${removeError.message}`;
        }
      }

      setEditingId(null);
      setMediaRevision((revision) => revision + 1);
      setManagerMessage(`Na-update na ang activity.${oldFileMessage}`);
    } catch (error) {
      let detail = error.message;
      if (replacementPath) {
        const { error: cleanupError } = await bucket.remove([replacementPath]);
        if (cleanupError) {
          detail = `${detail} Hindi rin na-clean up ang replacement file: ${cleanupError.message}`;
        }
      }
      setManagerMessage(`Hindi na-update ang activity: ${detail}`);
    } finally {
      setUploading(false);
    }
  }

  function openImage(item) {
    setLightboxItem(item);
    setImageZoom(1);
    setImageOffset({ x: 0, y: 0 });
  }

  function closeLightbox() {
    setLightboxItem(null);
    setImageZoom(1);
    setImageOffset({ x: 0, y: 0 });
  }

  function updateImageZoom(nextZoom) {
    const constrainedZoom = Math.min(5, Math.max(1, nextZoom));
    setImageZoom(constrainedZoom);
    if (constrainedZoom === 1) {
      setImageOffset({ x: 0, y: 0 });
    }
  }

  function renderMedia(item) {
    if (item.content_type?.startsWith("image/")) {
      return (
        <button
          type="button"
          onClick={() => openImage(item)}
          className="block h-56 w-full cursor-zoom-in overflow-hidden rounded-xl bg-black"
          aria-label={`Zoom in on ${item.title}`}
        >
          <img
            src={item.url}
            alt={item.title}
            loading="lazy"
            className="h-full w-full object-contain transition-transform duration-200 hover:scale-[1.02]"
          />
        </button>
      );
    }

    if (item.content_type?.startsWith("video/")) {
      return (
        <video
          src={item.url}
          controls
          preload="metadata"
          className="h-56 w-full rounded-xl bg-black object-contain"
        >
          Hindi suportado ng browser ang video playback.
        </video>
      );
    }

    if (item.content_type === "application/pdf") {
      const downloadUrl = new URL(item.url);
      downloadUrl.searchParams.set("download", item.file_name);

      return (
        <>
          <iframe
            src={item.url}
            title={`PDF preview: ${item.title}`}
            className="h-56 w-full rounded-xl border border-slate-700 bg-white"
          />
          <div className="mt-3 flex gap-4 text-sm font-medium">
            <a href={item.url} target="_blank" rel="noreferrer" className="text-cyan-500 underline">
              Open PDF
            </a>
            <a href={downloadUrl.toString()} className="text-cyan-500 underline">
              Download PDF
            </a>
          </div>
        </>
      );
    }

    const downloadUrl = new URL(item.url);
    downloadUrl.searchParams.set("download", item.file_name);
    return (
      <>
        <a
          href={item.url}
          target="_blank"
          rel="noreferrer"
          className={`flex h-56 flex-col items-center justify-center gap-3 rounded-xl border ${secondaryButton}`}
        >
          <span className="text-4xl" aria-hidden="true">📄</span>
          <span className="max-w-full truncate px-4 font-medium">{item.file_name}</span>
          <span className="text-sm">Open document</span>
        </a>
        <a href={downloadUrl.toString()} className="mt-3 inline-block text-sm font-medium text-cyan-500 underline">
          Download file
        </a>
      </>
    );
  }

  return (
    <section id="achievements" className={sectionAlt}>
      <div className="mx-auto max-w-6xl px-6 py-20">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-500">
              Achievements
            </p>
            <h2 className="mt-3 text-4xl font-bold">My Achievements &amp; Media</h2>
            <p className={`mt-4 max-w-2xl leading-7 ${mutedText}`}>
              Mga certificate, larawan, videos, at iba pang files.
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                const enabled = !adminModeEnabled;
                saveAdminModePreference(user.id, enabled);
                setAdminModeEnabled(enabled);
                setEditingId(null);
                setManagerMessage("");
              }}
              className={`rounded-lg border px-4 py-2 font-semibold transition ${secondaryButton}`}
              aria-pressed={adminModeEnabled}
              aria-controls={adminModeEnabled ? "media-manager" : undefined}
            >
              Admin mode: {adminModeEnabled ? "On" : "Off"}
            </button>
          )}
        </div>

        {managerPanelOpen && (
          <div
            id="media-manager"
            className={`portfolio-card mt-8 rounded-2xl border p-6 sm:p-8 ${cardStyle}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-2xl font-bold">
                  {isAdmin ? "Media manager" : "Admin sign-in"}
                </h3>
                <p className={`mt-2 ${mutedText}`}>
                  Admin-only ang upload, edit, replace, at delete controls;
                  public ang mga media na ilalagay rito.
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className={`rounded-lg border px-4 py-2 text-sm font-medium ${secondaryButton}`}
                >
                  Sign out
                </button>
              )}
              {!isAdmin && signInPanelOpen && (
                <button
                  type="button"
                  onClick={() => setSignInPanelOpen(false)}
                  className={`rounded-lg border px-4 py-2 text-sm font-medium ${secondaryButton}`}
                >
                  Close
                </button>
              )}
            </div>

            {!supabaseReady ? (
              <p className={`mt-6 rounded-lg border border-amber-500/40 p-4 ${mutedText}`}>
                Hindi naka-configure ang Supabase sa build na ito. I-set ang
                VITE_SUPABASE_URL at VITE_SUPABASE_ANON_KEY, pagkatapos ay
                buuin muli ang site. Huwag gamitin ang service_role key. Sundin
                ang{" "}
                <a
                  className="text-cyan-500 underline"
                  href="https://supabase.com/dashboard"
                  target="_blank"
                  rel="noreferrer"
                >
                  setup guide
                </a>{" "}
                para ma-enable ang uploads.
              </p>
            ) : authLoading ? (
              <p className={`mt-6 ${mutedText}`}>Tinitingnan ang admin session...</p>
            ) : recoveryMode ? (
              <form
                onSubmit={handlePasswordUpdate}
                className="mt-6 grid gap-4 sm:grid-cols-2"
              >
                <div className="sm:col-span-2">
                  <label
                    htmlFor="media-new-password"
                    className="mb-2 block font-medium"
                  >
                    New Supabase password
                  </label>
                  <input
                    id="media-new-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    className={`w-full rounded-lg border bg-transparent px-4 py-3 outline-none focus:border-cyan-500 ${
                      isLight ? "border-slate-300" : "border-slate-700"
                    }`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    className="rounded-lg bg-cyan-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-cyan-400"
                  >
                    Set password
                  </button>
                </div>
              </form>
            ) : !user ? (
              <form
                onSubmit={handleSignIn}
                className="mt-6 grid gap-4 sm:grid-cols-2"
              >
                <div>
                  <label htmlFor="media-email" className="mb-2 block font-medium">
                    Admin email
                  </label>
                  <input
                    id="media-email"
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={`w-full rounded-lg border bg-transparent px-4 py-3 outline-none focus:border-cyan-500 ${
                      isLight ? "border-slate-300" : "border-slate-700"
                    }`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="media-password"
                    className="mb-2 block font-medium"
                  >
                    Password
                  </label>
                  <input
                    id="media-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className={`w-full rounded-lg border bg-transparent px-4 py-3 outline-none focus:border-cyan-500 ${
                      isLight ? "border-slate-300" : "border-slate-700"
                    }`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    className="rounded-lg bg-cyan-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-cyan-400"
                  >
                    Sign in to manage media
                  </button>
                  <button
                    type="button"
                    onClick={handlePasswordRecoveryRequest}
                    className="ml-4 text-sm font-medium text-cyan-500 underline"
                  >
                    Forgot password / set password
                  </button>
                </div>
              </form>
            ) : !adminUid ? (
              <p className={`mt-6 text-amber-500`} role="alert">
                Hindi pa naka-set ang admin user ID sa deployment configuration.
              </p>
            ) : !isAdmin ? (
              <p className={`mt-6 text-rose-500`} role="alert">
                Hindi admin ang signed-in account na ito.
              </p>
            ) : (
              <form onSubmit={handleUpload} className="mt-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="media-title" className="mb-2 block font-medium">
                      Title
                    </label>
                    <input
                      id="media-title"
                      name="title"
                      type="text"
                      maxLength="120"
                      required
                      className={`w-full rounded-lg border bg-transparent px-4 py-3 outline-none focus:border-cyan-500 ${
                        isLight ? "border-slate-300" : "border-slate-700"
                      }`}
                      placeholder="e.g. Programming certificate"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="media-category"
                      className="mb-2 block font-medium"
                    >
                      Category
                    </label>
                    <select
                      id="media-category"
                      name="category"
                      className={`w-full rounded-lg border bg-transparent px-4 py-3 outline-none focus:border-cyan-500 ${
                        isLight
                          ? "border-slate-300 text-slate-900"
                          : "border-slate-700 text-white"
                      }`}
                    >
                      <option value="achievement">Achievement</option>
                      <option value="project">Project</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="media-academic-period"
                    className="mb-2 block font-medium"
                  >
                    Academic period
                  </label>
                  <select
                    id="media-academic-period"
                    name="academic_period"
                    required
                    defaultValue=""
                    className={`w-full rounded-lg border bg-transparent px-4 py-3 outline-none focus:border-cyan-500 ${
                      isLight
                        ? "border-slate-300 text-slate-900"
                        : "border-slate-700 text-white"
                    }`}
                  >
                    <option value="" disabled>Select a period</option>
                    {academicPeriods.map((period) => (
                      <option key={period} value={period}>{period}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="media-description"
                    className="mb-2 block font-medium"
                  >
                    Description (optional)
                  </label>
                  <textarea
                    id="media-description"
                    name="description"
                    rows="2"
                    maxLength="500"
                    className={`w-full resize-y rounded-lg border bg-transparent px-4 py-3 outline-none focus:border-cyan-500 ${
                      isLight ? "border-slate-300" : "border-slate-700"
                    }`}
                  />
                </div>
                <div>
                  <label htmlFor="media-file" className="mb-2 block font-medium">
                    File <span className={mutedText}>(up to 50 MB)</span>
                  </label>
                  <input
                    id="media-file"
                    name="file"
                    type="file"
                    accept="image/*,video/*,.heic,.heif,.avif,.mov,.m4v,.3gp,.pdf,.txt,.zip,.doc,.docx,.ppt,.pptx,.xls,.xlsx"
                    required
                    onClick={() => {
                      saveAdminModePreference(user.id, true);
                      setAdminModeEnabled(true);
                    }}
                    onChange={(event) =>
                      setSelectedUploadFile(event.target.files?.[0] || null)
                    }
                    className={`block min-h-12 w-full max-w-full cursor-pointer rounded-lg border border-dashed p-2 text-sm ${mutedText} file:mr-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-cyan-500 file:px-3 file:py-2 file:font-semibold file:text-slate-950`}
                  />
                  <p className={`mt-2 text-xs ${mutedText}`}>
                    Pumili mula sa Photos o Files. Kasama ang HEIC/HEIF at MOV ng phone; hanggang 50 MB bawat file.
                    {selectedUploadFile && (
                      <span className="mt-1 block break-all">
                        Napili: {selectedUploadFile.name} ({formatFileSize(selectedUploadFile.size)})
                      </span>
                    )}
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={uploading}
                  className="rounded-lg bg-cyan-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {uploading ? "Uploading..." : "Upload file"}
                </button>
              </form>
            )}

            {managerMessage && (
              <p className={`mt-4 text-sm ${mutedText}`} role="status">
                {managerMessage}
              </p>
            )}

            {isAdmin && media.length > 0 && (
              <div className="mt-8 border-t border-slate-700 pt-6">
                <h4 className="font-semibold">Uploaded files</h4>
                <ul className="mt-3 space-y-3">
                  {media.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3"
                    >
                      <span className={`min-w-0 truncate ${mutedText}`}>
                        {item.title} <span className="text-xs">({item.academic_period || "Final"})</span>
                      </span>
                      <div className="flex gap-4">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId((current) => current === item.id ? null : item.id);
                            setManagerMessage("");
                          }}
                          className="text-sm font-medium text-cyan-500 hover:text-cyan-400"
                        >
                          {editingId === item.id ? "Cancel edit" : "Edit"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          className="text-sm font-medium text-rose-500 hover:text-rose-400"
                        >
                          Delete
                        </button>
                      </div>
                      {editingId === item.id && (
                        <form
                          key={`edit-${item.id}`}
                          onSubmit={(event) => handleSaveEdit(event, item)}
                          className="w-full space-y-4 rounded-xl border border-slate-700 p-4"
                        >
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                              <label htmlFor={`edit-title-${item.id}`} className="mb-2 block text-sm font-medium">Title</label>
                              <input
                                id={`edit-title-${item.id}`}
                                name="title"
                                required
                                maxLength="120"
                                defaultValue={item.title}
                                className={`w-full rounded-lg border bg-transparent px-4 py-3 outline-none focus:border-cyan-500 ${isLight ? "border-slate-300" : "border-slate-700"}`}
                              />
                            </div>
                            <div>
                              <label htmlFor={`edit-category-${item.id}`} className="mb-2 block text-sm font-medium">Category</label>
                              <select
                                id={`edit-category-${item.id}`}
                                name="category"
                                defaultValue={item.category}
                                className={`w-full rounded-lg border bg-transparent px-4 py-3 outline-none focus:border-cyan-500 ${isLight ? "border-slate-300 text-slate-900" : "border-slate-700 text-white"}`}
                              >
                                <option value="achievement">Achievement</option>
                                <option value="project">Project</option>
                                <option value="other">Other</option>
                              </select>
                            </div>
                          </div>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                              <label htmlFor={`edit-period-${item.id}`} className="mb-2 block text-sm font-medium">Academic period</label>
                              <select
                                id={`edit-period-${item.id}`}
                                name="academic_period"
                                required
                                defaultValue={item.academic_period || "Final"}
                                className={`w-full rounded-lg border bg-transparent px-4 py-3 outline-none focus:border-cyan-500 ${isLight ? "border-slate-300 text-slate-900" : "border-slate-700 text-white"}`}
                              >
                                {academicPeriods.map((period) => (
                                  <option key={period} value={period}>{period}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label htmlFor={`edit-file-${item.id}`} className="mb-2 block text-sm font-medium">Replace file (optional)</label>
                              <input
                                id={`edit-file-${item.id}`}
                                name="file"
                                type="file"
                                accept="image/*,video/*,.heic,.heif,.avif,.mov,.m4v,.3gp,.pdf,.txt,.zip,.doc,.docx,.ppt,.pptx,.xls,.xlsx"
                                onClick={() => {
                                  saveAdminModePreference(user.id, true);
                                  setAdminModeEnabled(true);
                                }}
                                className={`block min-h-12 w-full max-w-full cursor-pointer rounded-lg border border-dashed p-2 text-sm ${mutedText} file:mr-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-cyan-500 file:px-3 file:py-2 file:font-semibold file:text-slate-950`}
                              />
                              <p className={`mt-2 text-xs ${mutedText}`}>
                                Photos, HEIC/HEIF, MOV, PDF, at iba pang supported files hanggang 50 MB.
                              </p>
                            </div>
                          </div>
                          <div>
                            <label htmlFor={`edit-description-${item.id}`} className="mb-2 block text-sm font-medium">Description</label>
                            <textarea
                              id={`edit-description-${item.id}`}
                              name="description"
                              rows="2"
                              maxLength="500"
                              defaultValue={item.description}
                              className={`w-full resize-y rounded-lg border bg-transparent px-4 py-3 outline-none focus:border-cyan-500 ${isLight ? "border-slate-300" : "border-slate-700"}`}
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={uploading}
                            className="rounded-lg bg-cyan-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {uploading ? "Saving..." : "Save changes"}
                          </button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {mediaError && (
          <p className="mt-8 text-rose-500" role="alert">
            {mediaError}
          </p>
        )}
        {supabaseReady && mediaLoading && (
          <p className={`mt-8 ${mutedText}`}>Nilo-load ang media...</p>
        )}
        <div className="mt-10 space-y-12">
          {academicPeriods.map((period) => {
            const periodMedia = getMediaForPeriod(media, period);

            return (
              <section key={period} aria-labelledby={`period-${period}`}>
                <h3
                  id={`period-${period}`}
                  className="border-b border-slate-700 pb-3 text-2xl font-bold"
                >
                  {period}
                </h3>
                {periodMedia.length > 0 ? (
                  <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {periodMedia.map((item) => (
                      <article
                        key={item.id}
                        className={`portfolio-card min-w-0 rounded-2xl border p-4 ${cardStyle}`}
                      >
                        {renderMedia(item)}
                        <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-cyan-500">
                          {item.category}
                        </p>
                        <h4 className="mt-2 text-xl font-bold">{item.title}</h4>
                        {item.description && (
                          <p
                            className={`mt-2 whitespace-pre-wrap text-sm leading-6 ${mutedText}`}
                          >
                            {item.description}
                          </p>
                        )}
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className={`mt-4 ${mutedText}`}>
                    {supabaseReady && mediaLoading
                      ? "Nilo-load ang activities..."
                      : "Wala pang activities sa period na ito."}
                  </p>
                )}
              </section>
            );
          })}
        </div>
        {lightboxItem && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-4 sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-label={`Image viewer: ${lightboxItem.title}`}
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                closeLightbox();
              }
            }}
          >
            <button
              type="button"
              onClick={closeLightbox}
              className="absolute right-4 top-4 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-black/70 text-2xl text-white transition hover:border-cyan-400 hover:text-cyan-300"
              aria-label="Close image viewer"
            >
              ×
            </button>

            <div className="absolute left-1/2 top-4 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/20 bg-black/75 p-1.5">
              <button
                type="button"
                onClick={() => updateImageZoom(imageZoom - 0.25)}
                disabled={imageZoom <= 1}
                className="flex h-9 w-9 items-center justify-center rounded-full text-xl text-white hover:bg-white/10 disabled:opacity-40"
                aria-label="Zoom out"
              >
                −
              </button>
              <span className="min-w-14 text-center text-sm font-semibold text-white">
                {Math.round(imageZoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => updateImageZoom(imageZoom + 0.25)}
                disabled={imageZoom >= 5}
                className="flex h-9 w-9 items-center justify-center rounded-full text-xl text-white hover:bg-white/10 disabled:opacity-40"
                aria-label="Zoom in"
              >
                +
              </button>
            </div>

            <div
              className="flex h-full max-h-[86vh] w-full max-w-[92vw] items-center justify-center overflow-hidden"
              onWheel={(event) => {
                event.preventDefault();
                updateImageZoom(
                  imageZoom + (event.deltaY < 0 ? 0.25 : -0.25)
                );
              }}
            >
              <img
                src={lightboxItem.url}
                alt={lightboxItem.title}
                draggable="false"
                onPointerDown={(event) => {
                  if (imageZoom > 1) {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    setDragStart({
                      pointerX: event.clientX,
                      pointerY: event.clientY,
                      offsetX: imageOffset.x,
                      offsetY: imageOffset.y,
                    });
                  }
                }}
                onPointerMove={(event) => {
                  if (!dragStart) {
                    return;
                  }
                  setImageOffset({
                    x: dragStart.offsetX + event.clientX - dragStart.pointerX,
                    y: dragStart.offsetY + event.clientY - dragStart.pointerY,
                  });
                }}
                onPointerUp={() => setDragStart(null)}
                onPointerCancel={() => setDragStart(null)}
                className={`max-h-full max-w-full select-none object-contain ${
                  imageZoom > 1 ? "cursor-grab active:cursor-grabbing" : ""
                }`}
                style={{
                  transform: `scale(${imageZoom}) translate(${imageOffset.x / imageZoom}px, ${imageOffset.y / imageZoom}px)`,
                  transformOrigin: "center",
                }}
              />
            </div>

            <p className="absolute bottom-4 left-1/2 max-w-[70vw] -translate-x-1/2 truncate rounded-full bg-black/75 px-4 py-2 text-center text-sm text-white">
              {lightboxItem.title}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

export default MediaSection;
