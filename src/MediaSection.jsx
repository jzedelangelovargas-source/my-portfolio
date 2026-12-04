import { useEffect, useState } from "react";
import { supabase, supabaseReady } from "./supabase.js";

const bucketName = "portfolio-media";
const maximumFileSize = 50 * 1024 * 1024;
const adminUid = import.meta.env.VITE_SUPABASE_ADMIN_UID;
const allowedTypes = new Set([
  "application/pdf",
  "text/plain",
  "application/zip",
  "application/x-zip-compressed",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

function isSupportedFile(file) {
  return (
    file.type.startsWith("image/") ||
    file.type.startsWith("video/") ||
    allowedTypes.has(file.type)
  );
}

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
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [managerOpen, setManagerOpen] = useState(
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

  const isAdmin = Boolean(user && adminUid && user.id === adminUid);
  const imageItems = media.filter((item) => item.content_type?.startsWith("image/"));
  const activeImageIndex = imageItems.length
    ? selectedImageIndex % imageItems.length
    : 0;
  const activeImage = imageItems[activeImageIndex] || null;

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
      }
      if (event === "SIGNED_OUT") {
        setManagerOpen(false);
      }
      setUser(session?.user || null);
      setAuthLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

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

    if (!(file instanceof File) || file.size === 0) {
      setManagerMessage("Pumili muna ng file na ia-upload.");
      return;
    }

    if (!isSupportedFile(file)) {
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
        contentType: file.type,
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
        content_type: file.type,
        file_name: file.name,
        storage_path: storagePath,
        url: data.publicUrl,
        owner_uid: user.id,
      });

      if (recordError) {
        throw recordError;
      }

      form.reset();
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
    if (!window.confirm(`Burahin ang "${item.title}"?`)) {
      return;
    }

    setManagerMessage("");
    const bucket = supabase.storage.from(bucketName);
    const { error: storageError } = await bucket.remove([item.storage_path]);
    if (storageError) {
      setManagerMessage(`Hindi nabura ang file: ${storageError.message}`);
      return;
    }

    const { error: recordError } = await supabase
      .from("media")
      .delete()
      .eq("id", item.id);

    if (recordError) {
      setManagerMessage(`Hindi nabura ang file record: ${recordError.message}`);
      return;
    }

    setMediaRevision((revision) => revision + 1);
    setManagerMessage("Nabura na ang file.");
  }

  function renderMedia(item) {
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

    return (
      <a
        href={item.url}
        target="_blank"
        rel="noreferrer"
        className={`flex h-56 flex-col items-center justify-center gap-3 rounded-xl border ${secondaryButton}`}
      >
        <span className="text-4xl" aria-hidden="true">
          📄
        </span>
        <span className="max-w-full truncate px-4 font-medium">
          {item.file_name}
        </span>
        <span className="text-sm">Buksan o i-download</span>
      </a>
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
                setManagerOpen((current) => !current);
                setManagerMessage("");
              }}
              className={`rounded-lg border px-4 py-2 font-semibold transition ${secondaryButton}`}
              aria-expanded={managerOpen}
              aria-controls="media-manager"
            >
              {managerOpen ? "Isara ang manager" : "Manage media"}
            </button>
          )}
        </div>

        {managerOpen && (
          <div
            id="media-manager"
            className={`mt-8 rounded-2xl border p-6 sm:p-8 ${cardStyle}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-2xl font-bold">Media manager</h3>
                <p className={`mt-2 ${mutedText}`}>
                  Private ang upload at delete controls; public ang mga media na
                  ilalagay rito.
                </p>
              </div>
              {user && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className={`rounded-lg border px-4 py-2 text-sm font-medium ${secondaryButton}`}
                >
                  Sign out
                </button>
              )}
            </div>

            {!supabaseReady ? (
              <p className={`mt-6 rounded-lg border border-amber-500/40 p-4 ${mutedText}`}>
                Hindi pa naka-configure ang Supabase. Sundin ang{" "}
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
                    accept="image/*,video/*,.pdf,.txt,.zip,.doc,.docx,.ppt,.pptx,.xls,.xlsx"
                    required
                    className={`block w-full text-sm ${mutedText} file:mr-4 file:rounded-lg file:border-0 file:bg-cyan-500 file:px-4 file:py-2 file:font-semibold file:text-slate-950`}
                  />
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
                        {item.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        className="text-sm font-medium text-rose-500 hover:text-rose-400"
                      >
                        Delete
                      </button>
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
        {supabaseReady && mediaLoading ? (
          <p className={`mt-10 ${mutedText}`}>Nilo-load ang media...</p>
        ) : media.length === 0 ? (
          <p className={`mt-10 rounded-2xl border p-8 text-center ${cardStyle} ${mutedText}`}>
            Wala pang naka-upload na achievements o media.
          </p>
        ) : (
          <>
            {activeImage && (
              <div className="mt-10 overflow-hidden rounded-2xl border border-slate-800 bg-black shadow-2xl shadow-cyan-950/20">
                <div className="relative flex h-[70vh] min-h-[320px] max-h-[560px] items-center justify-center px-14 py-8 sm:px-20">
                  <img
                    key={activeImage.id}
                    src={activeImage.url}
                    alt={activeImage.title}
                    className="max-h-full max-w-full object-contain"
                  />
                  <div className="absolute left-1/2 top-4 -translate-x-1/2 rounded-full border border-cyan-500/40 bg-black/70 px-4 py-1 text-sm font-medium text-white">
                    {activeImageIndex + 1} / {imageItems.length}
                  </div>
                  {imageItems.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedImageIndex(
                            (activeImageIndex - 1 + imageItems.length) %
                              imageItems.length
                          )
                        }
                        className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg border border-cyan-500/40 bg-black/60 text-2xl text-white transition hover:border-cyan-400 hover:text-cyan-300 sm:left-6"
                        aria-label="Previous photo"
                      >
                        ‹
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedImageIndex(
                            (activeImageIndex + 1) % imageItems.length
                          )
                        }
                        className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg border border-cyan-500/40 bg-black/60 text-2xl text-white transition hover:border-cyan-400 hover:text-cyan-300 sm:right-6"
                        aria-label="Next photo"
                      >
                        ›
                      </button>
                    </>
                  )}
                  <p className="absolute bottom-4 left-1/2 max-w-[80%] -translate-x-1/2 truncate text-center text-sm text-white/80">
                    {activeImage.title}
                  </p>
                </div>
                {imageItems.length > 1 && (
                  <div className="flex justify-center gap-2 overflow-x-auto border-t border-white/10 bg-black/90 p-3">
                    {imageItems.map((image, index) => (
                      <button
                        key={image.id}
                        type="button"
                        onClick={() => setSelectedImageIndex(index)}
                        className={`h-12 w-14 shrink-0 overflow-hidden rounded-md border-2 transition sm:h-14 sm:w-16 ${
                          index === activeImageIndex
                            ? "border-cyan-400 opacity-100"
                            : "border-transparent opacity-55 hover:opacity-100"
                        }`}
                        aria-label={`Show photo ${index + 1}: ${image.title}`}
                        aria-current={
                          index === activeImageIndex ? "true" : undefined
                        }
                      >
                        <img
                          src={image.url}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {media.some((item) => !item.content_type?.startsWith("image/")) && (
              <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {media
                  .filter((item) => !item.content_type?.startsWith("image/"))
                  .map((item) => (
                    <article
                      key={item.id}
                      className={`rounded-2xl border p-4 ${cardStyle}`}
                    >
                      {renderMedia(item)}
                      <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-cyan-500">
                        {item.category}
                      </p>
                      <h3 className="mt-2 text-xl font-bold">{item.title}</h3>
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
            )}
          </>
        )}
      </div>
    </section>
  );
}

export default MediaSection;
