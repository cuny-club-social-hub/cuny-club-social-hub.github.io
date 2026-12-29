import {generateCaptions} from '../lib/captions';
import React, { useCallback, useEffect, useState } from 'react';
import {
  FileText,
  Film,
  Image as ImageIcon,
  Download,
  Upload,
  Trash2,
  ExternalLink,
  Subtitles,
  Lock,
  Globe,
  Plus, X,
} from 'lucide-react';
import { demoRole, getSupabaseClient } from '../lib/supabaseClient';
import type {
  ClubDocumentItem,
  ClubDocumentType,
  ClubDocumentVisibility,
  ClubMediaItem,
  ClubMediaType,
} from '../types';

interface ClubMediaAndDocsPanelProps {
  clubId: string;
  clubName: string;
  canManage: boolean; // True for club officers / advisors / platform admins
  canViewMemberDocs: boolean; // True for active members, advisors, officers, admins
  currentUserName?: string;
}

const MAX_MEDIA_BYTES = 50 * 1024 * 1024; // 50 MB free-tier guardrail
const MAX_DOC_BYTES = 25 * 1024 * 1024; // 25 MB

// Demo files belong to the current page only. Never persist student files on disk.
const previewMedia = new Map<string, ClubMediaItem[]>();
const previewDocuments = new Map<string, ClubDocumentItem[]>();

function useClubFiles<T>(store: Map<string,T[]>, clubId: string) {
  const [files, setFiles] = useState<T[]>(() => demoRole ? store.get(clubId) ?? [] : []);
  const update = useCallback((next: React.SetStateAction<T[]>) => {
    if (!demoRole) return setFiles(next);
    const items = typeof next === 'function' ? next(store.get(clubId) ?? []) : next;
    store.set(clubId, items);
    setFiles(items);
  }, [clubId,store]);
  return [files, update] as const;
}

export function ClubMediaAndDocsPanel({
  clubId,
  clubName,
  canManage,
  canViewMemberDocs,
  currentUserName = 'Club Officer',
}: ClubMediaAndDocsPanelProps) {
  const [activeTab, setActiveTab] = useState<'videos' | 'photos' | 'documents'>('videos');
  const [mediaItems, setMediaItems] = useClubFiles(previewMedia, clubId);
  const [documents, setDocuments] = useClubFiles(previewDocuments, clubId);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Upload form state
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [altText, setAltText] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [albumName, setAlbumName] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);

  const [photoPreview,setPhotoPreview] = useState('');
  useEffect(()=>{
    if(!showUploadForm || activeTab!=='photos' || !mediaFile) return;
    const url=URL.createObjectURL(mediaFile);
    setPhotoPreview(url);
    return ()=>{URL.revokeObjectURL(url);setPhotoPreview('')};
  },[activeTab,mediaFile,showUploadForm]);

  const [docType, setDocType] = useState<ClubDocumentType>('minutes');
  const [docVisibility, setDocVisibility] = useState<ClubDocumentVisibility>('members');
  const [captionProgress,setCaptionProgress]=useState('');
  const [captionError,setCaptionError]=useState(false);
  const [silent,setSilent]=useState(false);
  const [captions,setCaptions]=useState<string[]>([]);
  const automatic=React.useMemo(()=>captions.length ? new File([captions.join('\n\n')+'\n'],'automatic-en.vtt',{type:'text/vtt'}) : null,[captions]);
  const [manual,setManual]=useState<File|null>(null);
  const vttFile=manual ?? automatic;
  useEffect(()=>{
    setCaptionError(false);
    setCaptionProgress('');
    setCaptions([]);
    if(!showUploadForm || activeTab!=='videos' || !mediaFile || silent || manual || mediaFile.size>MAX_MEDIA_BYTES) return;
    const controller=new AbortController();
    setCaptionProgress('Reading the audio track…');
    generateCaptions(mediaFile,setCaptionProgress,controller.signal).then(async file=>{
      const cues=(await file.text()).trim().split('\n\n');
      if(!controller.signal.aborted) setCaptions(cues);
    }).catch(()=>{
      if(!controller.signal.aborted) setCaptionError(true);
    }).finally(()=>{
      if(!controller.signal.aborted) setCaptionProgress('');
    });
    return ()=>controller.abort();
  },[activeTab,mediaFile,showUploadForm,manual,silent]);

  const [meetingDate, setMeetingDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!getSupabaseClient()) return;
    setLoading(true);
    setErrorMessage('');
    try {
      const [mediaRes, docRes] = await Promise.all([
        getSupabaseClient()!
          .from('club_media')
          .select('*')
          .eq('club_id', clubId)
          .order('created_at', { ascending: false }),
        getSupabaseClient()!
          .from('club_documents')
          .select('*')
          .eq('club_id', clubId)
          .order('meeting_date', { ascending: false, nullsFirst: false }),
      ]);

      if (mediaRes.error || docRes.error) setErrorMessage('Some files could not be loaded. Please refresh or check your access.');
      if (!mediaRes.error && mediaRes.data) {
        setMediaItems(
          mediaRes.data.map((row: Record<string, unknown>) => ({
            id: String(row.id),
            clubId: String(row.club_id),
            mediaType: row.media_type as ClubMediaType,
            title: String(row.title),
            description: row.description ? String(row.description) : undefined,
            altText: String(row.alt_text),
            storagePath: row.storage_path ? String(row.storage_path) : undefined,
            externalUrl: row.external_url ? String(row.external_url) : undefined,
            captionVttPath: row.caption_vtt_path ? String(row.caption_vtt_path) : undefined,
            albumName: row.album_name ? String(row.album_name) : undefined,
            eventId: row.event_id ? String(row.event_id) : undefined,
            uploadedBy: String(row.uploaded_by),
            isPublic: Boolean(row.is_public),
            createdAt: String(row.created_at),
            updatedAt: String(row.updated_at),
          }))
        );
      }

      if (!docRes.error && docRes.data) {
        setDocuments(
          docRes.data.map((row: Record<string, unknown>) => ({
            id: String(row.id),
            clubId: String(row.club_id),
            docType: row.doc_type as ClubDocumentType,
            title: String(row.title),
            meetingDate: row.meeting_date ? String(row.meeting_date) : undefined,
            storagePath: String(row.storage_path),
            mimeType: String(row.mime_type),
            fileSizeBytes: typeof row.file_size_bytes === 'number' ? row.file_size_bytes : undefined,
            visibility: row.visibility as ClubDocumentVisibility,
            uploadedBy: String(row.uploaded_by),
            createdAt: String(row.created_at),
            updatedAt: String(row.updated_at),
          }))
        );
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load club media and documents.');
    } finally {
      setLoading(false);
    }
  }, [clubId, setDocuments, setMediaItems]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const getPublicMediaUrl = (path?: string) => {
    if (path?.startsWith('blob:') && !getSupabaseClient()) return path;
    if (!path || !getSupabaseClient()) return undefined;
    return getSupabaseClient()!.storage.from('club-media').getPublicUrl(path).data.publicUrl;
  };

  const handleOpenDocument = async (doc: ClubDocumentItem) => {
    if (!getSupabaseClient()) {
      if (doc.storagePath.startsWith('blob:')) window.open(doc.storagePath,'_blank','noopener,noreferrer');
      return;
    }
    setErrorMessage('');
    const { data, error } = await getSupabaseClient()!.storage
      .from('club-documents')
      .createSignedUrl(doc.storagePath, 300);
    if (error || !data?.signedUrl) {
      setErrorMessage('Could not generate a secure download link. Check your club membership status.');
      return;
    }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setErrorMessage('');
    setStatusMessage('');

    if (!title.trim()) {
      setErrorMessage('Please enter a title.');
      return;
    }

    if (!mediaFile && !(activeTab==='videos' && externalUrl.trim())) {
      setErrorMessage(activeTab==='videos' ? 'Choose a video or enter a video link.' : 'Choose a file before saving.');
      return;
    }
    if (activeTab==='photos' && mediaFile) {
      if (!['image/jpeg','image/png','image/webp'].includes(mediaFile.type) || mediaFile.size>MAX_MEDIA_BYTES) {
        setErrorMessage('Choose a JPG, PNG or WebP photo up to 50 MB.');
        return;
      }
      const image = new Image();
      image.src = photoPreview;
      try { await image.decode(); } catch {
        setErrorMessage('This photo could not be displayed. Try a different JPG, PNG or WebP.');
        return;
      }
    }
    if (activeTab==='documents' && mediaFile && mediaFile.size>MAX_DOC_BYTES) {
      setErrorMessage('Choose a document up to 25 MB.');
      return;
    }
    if (activeTab==='videos' && mediaFile && mediaFile.size>MAX_MEDIA_BYTES) {
      setErrorMessage('Choose a video under 50 MB or use a hosted link.');
      return;
    }
    if (activeTab==='videos' && mediaFile && !silent && !vttFile) {
      setErrorMessage('Wait for captions or provide a corrected VTT file.');
      return;
    }
    if (externalUrl.trim() && activeTab === 'videos' && !/^https?:\/\//i.test(externalUrl.trim())) {
      setErrorMessage('Enter a web link starting with https:// or http://.');
      return;
    }
    const sb = getSupabaseClient();
    if (!sb && !demoRole) {
      setErrorMessage('Storage is unavailable. Your file has not been saved.');
      return;
    }
    if (!sb) {
      const id = `local-${activeTab}-${Date.now()}`;
      const nowIso = new Date().toISOString();
      if (activeTab === 'documents') {
        const localDoc: ClubDocumentItem = {
          id,
          clubId,
          docType,
          title: title.trim(),
          meetingDate: meetingDate || undefined,
          storagePath: mediaFile ? URL.createObjectURL(mediaFile) : '#',
          mimeType: mediaFile?.type || 'application/pdf',
          fileSizeBytes: mediaFile?.size,
          visibility: docVisibility,
          uploadedBy: currentUserName,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setDocuments((prev) => [localDoc, ...prev]);
        setStatusMessage(`Added "${localDoc.title}" in local preview mode.`);
      } else {
        if (!altText.trim()) {
          setErrorMessage('Accessible alt text / caption summary is required (WCAG 2.2 AA).');
          return;
        }
        const localMedia: ClubMediaItem = {
          id,
          clubId,
          mediaType: activeTab === 'videos' ? 'video' : 'photo',
          title: title.trim(),
          description: description.trim() || undefined,
          altText: altText.trim(),
          externalUrl: mediaFile ? URL.createObjectURL(mediaFile) : externalUrl.trim() || undefined,
          captionVttPath: vttFile ? URL.createObjectURL(vttFile) : undefined,
          albumName: albumName.trim() || undefined,
          uploadedBy: currentUserName,
          isPublic: true,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setMediaItems((prev) => [localMedia, ...prev]);
        setStatusMessage(`Added "${localMedia.title}" in local preview mode.`);
      }
      setTitle('');
      setDescription('');
      setAltText('');
      setExternalUrl('');
      setMediaFile(null);
      setManual(null); setSilent(false);
      setShowUploadForm(false);
      return;
    }

    setSubmitting(true);
    try {
      const id = `${activeTab}-${Date.now()}`;
      const nowIso = new Date().toISOString();

      if (activeTab === 'documents') {
        if (!mediaFile) {
          setErrorMessage('Please select a document file (PDF, DOCX, MD, or TXT).');
          setSubmitting(false);
          return;
        }
        if (mediaFile.size > MAX_DOC_BYTES) {
          setErrorMessage('Document exceeds the 25 MB limit.');
          setSubmitting(false);
          return;
        }
        const safeName = mediaFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const storagePath = `${clubId}/${Date.now()}-${safeName}`;
        const { error: uploadErr } = await getSupabaseClient()!.storage
          .from('club-documents')
          .upload(storagePath, mediaFile, { contentType: mediaFile.type || 'application/pdf' });
        if (uploadErr) throw uploadErr;

        const { error: insertErr } = await getSupabaseClient()!.from('club_documents').insert({
          id,
          club_id: clubId,
          doc_type: docType,
          title: title.trim(),
          meeting_date: meetingDate || null,
          storage_path: storagePath,
          mime_type: mediaFile.type || 'application/pdf',
          file_size_bytes: mediaFile.size,
          visibility: docVisibility,
          uploaded_by: currentUserName,
          created_at: nowIso,
          updated_at: nowIso,
        });
        if (insertErr) throw insertErr;
        setStatusMessage(`Uploaded "${title.trim()}" to ${clubName} documents.`);
      } else {
        if (!altText.trim()) {
          setErrorMessage('Accessible alt text / caption summary is required (WCAG 2.2 AA).');
          setSubmitting(false);
          return;
        }
        if (!mediaFile && !externalUrl.trim()) {
          setErrorMessage('Provide either a file upload or an external video/media URL.');
          setSubmitting(false);
          return;
        }

        let storagePath: string | null = null;
        let captionVttPath: string | null = null;

        if (mediaFile) {
          if (mediaFile.size > MAX_MEDIA_BYTES) {
            setErrorMessage('File exceeds the 50 MB free-tier upload cap. Use an external video link instead.');
            setSubmitting(false);
            return;
          }
          const safeName = mediaFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
          storagePath = `${clubId}/${Date.now()}-${safeName}`;
          const { error: uploadErr } = await getSupabaseClient()!.storage
            .from('club-media')
            .upload(storagePath, mediaFile, { contentType: mediaFile.type });
          if (uploadErr) throw uploadErr;
        }

        if (activeTab === 'videos' && vttFile) {
          const safeVtt = vttFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
          captionVttPath = `${clubId}/${Date.now()}-${safeVtt}`;
          const { error: vttErr } = await getSupabaseClient()!.storage
            .from('club-media')
            .upload(captionVttPath, vttFile, { contentType: 'text/vtt' });
          if (vttErr) throw vttErr;
        }

        const mediaType: ClubMediaType = activeTab === 'videos' ? 'video' : 'photo';
        const { error: insertErr } = await getSupabaseClient()!.from('club_media').insert({
          id,
          club_id: clubId,
          media_type: mediaType,
          title: title.trim(),
          description: description.trim() || null,
          alt_text: altText.trim(),
          storage_path: storagePath,
          external_url: externalUrl.trim() || null,
          caption_vtt_path: captionVttPath,
          album_name: albumName.trim() || null,
          uploaded_by: currentUserName,
          is_public: true,
          created_at: nowIso,
          updated_at: nowIso,
        });
        if (insertErr) throw insertErr;
        setStatusMessage(`Published "${title.trim()}" to ${clubName}.`);
      }

      setTitle('');
      setDescription('');
      setAltText('');
      setExternalUrl('');
      setAlbumName('');
      setMediaFile(null);
      setManual(null); setSilent(false);
      setMeetingDate('');
      setShowUploadForm(false);
      await loadData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteMedia = async (item: ClubMediaItem) => {
    if (!canManage) return;
    if (demoRole) {
      for (const url of [item.externalUrl,item.captionVttPath]) {
        if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
      }
      setMediaItems(prev=>prev.filter(m=>m.id!==item.id));
      setStatusMessage('Removed from this preview.');
      return;
    }
    const sb = getSupabaseClient();
    if (!sb) return;
    const { error } = await sb.from('club_media').delete().eq('id', item.id).select('id').single();
    if (error) return setErrorMessage('Could not remove this item. Check your access.');
    if (!error) {
      setMediaItems((prev) => prev.filter((m) => m.id !== item.id));
      setStatusMessage(`Removed "${item.title}".`);
    }
  };

  const handleDeleteDocument = async (doc: ClubDocumentItem) => {
    if (!canManage) return;
    if (demoRole) {
      URL.revokeObjectURL(doc.storagePath);
      setDocuments(prev=>prev.filter(d=>d.id!==doc.id));
      setStatusMessage('Removed from this preview.');
      return;
    }
    const sb = getSupabaseClient();
    if (!sb) return;
    const { error } = await sb.from('club_documents').delete().eq('id', doc.id).select('id').single();
    if (error) return setErrorMessage('Could not remove this document. Check your access.');
    if (!error) {
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
      setStatusMessage(`Removed "${doc.title}".`);
    }
  };

  function resetUpload() {
    setTitle(''); setDescription(''); setAltText(''); setExternalUrl('');
    setMediaFile(null); setManual(null); setSilent(false); setCaptions([]);
    setDocVisibility('members'); setMeetingDate(''); setDocType('minutes');
    setErrorMessage(''); setStatusMessage('');
  }

  const videos = mediaItems.filter((m) => m.mediaType === 'video' || m.mediaType === 'training_video');
  const photos = mediaItems.filter((m) => m.mediaType === 'photo' || m.mediaType === 'flyer');

  return (
    <section
      aria-label={`${clubName} media and documents`}
      className="club-files bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
    >
      {/* Header & Tabs */}
      <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Club media and document sections" className="flex flex-wrap gap-2">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'videos'}
            disabled={submitting} onClick={() => {if(activeTab !== 'videos'){resetUpload();setActiveTab('videos')}}}
            className={`min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'videos'
                ? 'bg-[#0033A1] text-white'
                : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
            }`}
          >
            <Film className="w-4 h-4" aria-hidden="true" />
            <span>Videos ({videos.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'photos'}
            disabled={submitting} onClick={() => {if(activeTab !== 'photos'){resetUpload();setActiveTab('photos')}}}
            className={`min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'photos'
                ? 'bg-[#0033A1] text-white'
                : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
            }`}
          >
            <ImageIcon className="w-4 h-4" aria-hidden="true" />
            <span>Photo Gallery ({photos.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'documents'}
            disabled={submitting} onClick={() => {if(activeTab !== 'documents'){resetUpload();setActiveTab('documents')}}}
            className={`min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              activeTab === 'documents'
                ? 'bg-[#0033A1] text-white'
                : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
            }`}
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            <span>Minutes & Docs ({documents.length})</span>
          </button>
        </div>

        {canManage && (
          <button
            type="button"
            disabled={submitting} onClick={() => {resetUpload();setShowUploadForm(prev=>!prev)}}
            className="min-h-[44px] sm:min-h-0 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {showUploadForm ? <X size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
            <span>{showUploadForm ? 'Cancel Upload' : `Add ${activeTab === 'documents' ? 'Document' : activeTab === 'videos' ? 'Video' : 'Photo'}`}</span>
          </button>
        )}
      </div>

      {/* Live status feedback for screen readers */}
      <div aria-live="polite" className="px-4 sm:px-5 pt-3">
        {statusMessage && (
          <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 mb-3">
            {statusMessage}
          </p>
        )}
        {errorMessage && (
          <p role="alert" className="text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">
            {errorMessage}
          </p>
        )}
      </div>

      {/* Officer Upload Form */}
      {canManage && showUploadForm && (
        <form key={activeTab} onSubmit={handleUploadSubmit} className="mx-4 sm:mx-5 mb-5 p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
          <h4 className="text-sm font-bold text-slate-900">
            {activeTab === 'documents' ? 'Upload Document' : activeTab === 'videos' ? 'Add Video' : 'Add Photo'}
          </h4>

          <p className="text-xs leading-5 text-slate-600">
            {demoRole ? 'Demo only. Files stay in this browser tab until you refresh or close it.' :
              activeTab==='documents' ? 'Choose who can open this file on the club page.' :
              'Photos and videos appear publicly on the club page. Only share files approved for public viewing.'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs font-semibold text-slate-700">
              Title *
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={activeTab === 'documents' ? 'e.g., Dec 2026 General Body Minutes' : 'e.g., Fall AI Workshop Highlights'}
                className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs"
              />
            </label>

            {activeTab === 'documents' ? (
              <label className="block text-xs font-semibold text-slate-700">
                Document Type
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as ClubDocumentType)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs"
                >
                  <option value="minutes">Meeting Minutes</option>
                  <option value="agenda">Meeting Agenda</option>
                  <option value="constitution">Club Constitution</option>
                  <option value="flyer">Event Flyer</option>
                  <option value="other">Other Document</option>
                </select>
              </label>
            ) : (
              <label className="block text-xs font-semibold text-slate-700">
                Alt Text *
                <input
                  type="text"
                  required
                  value={altText}
                  onChange={(e) => setAltText(e.target.value)}
                  placeholder="Describe the video or image"
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs"
                />
              </label>
            )}
          </div>

          {activeTab === 'documents' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-slate-700">
                Meeting Date
                <input
                  type="date"
                  value={meetingDate}
                  onChange={(e) => setMeetingDate(e.target.value)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Visibility
                <select
                  value={docVisibility}
                  onChange={(e) => setDocVisibility(e.target.value as ClubDocumentVisibility)}
                  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs"
                >
                  <option value="members">Club Members & Advisors (Recommended)</option>
                  <option value="officers">Officers & Advisors Only</option>
                  <option value="public">Public (Anyone)</option>
                </select>
              </label>
            </div>
          )}

          <div className={activeTab==='videos' ? 'grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]' : ''}>
          <label className="block text-xs font-semibold text-slate-700">
            {activeTab === 'documents'
              ? 'Document File (PDF, DOCX — max 25 MB) *'
              : activeTab === 'videos'
              ? 'Upload video · MP4 or WebM, up to 50 MB'
              : 'Photo File (JPG, PNG, WebP) *'}
            <input
              type="file"
              disabled={activeTab==='videos' && Boolean(externalUrl.trim())}
              accept={
                activeTab === 'documents'
                  ? '.pdf,.docx,.md,.txt'
                  : activeTab === 'videos'
                  ? 'video/mp4,video/webm'
                  : 'image/jpeg,image/png,image/webp'
              }
              onChange={(e) => {setManual(null); setSilent(false); setCaptions([]); setMediaFile(e.target.files?.[0] ?? null)}}
              className="mt-1.5 block w-full min-w-0 disabled:opacity-60 text-xs text-slate-600 bg-white border border-dashed border-slate-300 rounded-xl p-2 cursor-pointer hover:border-[#0033A1] transition-colors file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#0033A1] file:text-white file:text-xs file:font-semibold file:cursor-pointer hover:file:bg-blue-800"
            />
          </label>

            {activeTab==='videos' && <>
              <span className="self-center text-center text-xs text-slate-500 sm:mt-5">or</span>
              <label className="block text-xs font-semibold text-slate-700">
                Video link · YouTube or Vimeo
                <input
                  type="url"
                  disabled={Boolean(mediaFile)}
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="Paste a video link"
                  className="mt-1.5 w-full h-11 px-3 py-2 disabled:opacity-60 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs"
                />
              </label>
            </>}
          </div>
          {activeTab==='photos' && photoPreview && <figure className="rounded-xl border bg-white p-3 flex items-center gap-3">
            <img src={photoPreview} alt="Selected photo preview" className="w-24 h-20 rounded-lg object-contain" />
            <figcaption className="min-w-0 text-xs text-slate-700">
              <strong className="block mb-1">Photo preview</strong>
              <span className="block truncate">{mediaFile?.name}</span>
              {demoRole ? 'Select Save to preview to add it to the gallery.' : 'Select Save & Publish to add it to the public gallery.'}
            </figcaption>
          </figure>}
          {activeTab==='videos' && mediaFile && <button type="button" className="file-action"
            onClick={event=>{
              const input=event.currentTarget.form?.querySelector<HTMLInputElement>('input[accept*="video/mp4"]');
              if(input) input.value='';
              setMediaFile(null);setManual(null);setSilent(false);setCaptions([]);
            }}>Remove video</button>}

          {activeTab==='videos' && <section aria-label="Video captions" className="rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs text-slate-700 space-y-2">
            <div className="flex items-start gap-3">
              <span className="rounded-lg bg-white text-[#0033A1] p-2 border border-blue-100"><Subtitles size={20} aria-hidden="true"/></span>
              <div className="min-w-0 flex-1">
                <h5 className="text-sm font-bold text-[#06265c]">{externalUrl.trim() && !mediaFile ? 'Video captions' : 'Automatic English captions'}</h5>
                <p role="status" className="leading-5 mt-0.5">{mediaFile ? captionProgress || (manual ? 'Using your caption file.' : automatic ? 'Captions ready. Review them before sharing.' : silent ? 'Video marked as silent.' : '') : externalUrl.trim() ? 'Linked videos use captions from YouTube or Vimeo.' : 'Captions are generated on your device. You can edit them before publishing.'}</p>
              </div>
              {!mediaFile && !externalUrl.trim() && <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-2 py-1 text-teal-800 font-semibold"><span className="rounded-full w-1.5 h-1.5 bg-teal-600"/>On</span>}
            </div>
                {captionError && <p role="alert">Could not transcribe this file. Check the audio and connection or provide captions below.</p>}
                {automatic && <details className="rounded-lg bg-white p-2">
                  <summary className="file-action">Review and edit captions ({captions.length-1})</summary>
                  <div className="max-h-60 overflow-auto space-y-2">
                    {captions.slice(1).map((cue,index)=>{
                      const [time,line]=cue.split('\n');
                      return <label key={time} className="block text-xs">{time}
                        <textarea required className="block w-full border rounded p-2 text-sm" value={line}
                          onChange={e=>{
                            const edited=e.target.value.replace(/[\r\n]+/g,' ').replaceAll('<','&lt;').replaceAll('-->','--&gt;');
                            setCaptions(current=>current.map((text,i)=>i===index+1?time+'\n'+edited:text));
                          }} />
                      </label>;
                    })}
                  </div>
                </details>}
                {automatic && <button type="button" className="file-action" onClick={()=>{
                  const link=document.createElement('a');
                  link.href=URL.createObjectURL(automatic); link.download=automatic.name; link.click();
                  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
                }}>Download captions to review</button>}
                {mediaFile && <>
                  <details key={mediaFile.name+mediaFile.lastModified} open={captionError || undefined}>
                    <summary className="file-action">Replace captions or upload a correction</summary>
                    <label>English captions (.vtt)<input type="file" accept=".vtt,text/vtt" className="mt-2 block w-full min-w-0 rounded-xl border border-dashed border-slate-400 bg-white p-2 text-xs" onChange={e=>{setManual(e.target.files?.[0]??null);setSilent(false)}}/></label>
                  </details>
                  {!manual && <label className="block"><input type="checkbox" checked={silent} onChange={e=>setSilent(e.target.checked)}/> This video has no audio</label>}
                </>}
          </section>}

          <button
            type="submit"
            disabled={submitting || Boolean(captionProgress)}
            className="min-h-[44px] sm:min-h-0 px-4 py-2 rounded-xl bg-[#0033A1] hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>{captionProgress ? 'Preparing captions…' : submitting ? 'Uploading...' : demoRole ? 'Save to preview' : 'Save & Publish'}</span>
          </button>
        </form>
      )}

      {/* Tab Content */}
      <div className="p-4 sm:p-5">
        {loading ? (
          <p className="text-xs text-slate-500 py-6 text-center">Loading club files...</p>
        ) : activeTab === 'videos' ? (
          videos.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
              No club videos or training recordings uploaded yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {videos.map((vid) => {
                const videoSrc = getPublicMediaUrl(vid.storagePath) || (vid.externalUrl?.startsWith('blob:') ? vid.externalUrl : undefined);
                const vttSrc = getPublicMediaUrl(vid.captionVttPath);
                return (
                  <article key={vid.id} className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50 flex flex-col">
                    {videoSrc ? (
                      <video
                        controls
                        crossOrigin="anonymous"
                        preload="metadata"
                        className="w-full aspect-video bg-black"
                        aria-label={vid.altText}
                      >
                        <source src={videoSrc} />
                        {vttSrc && <track kind="captions" src={vttSrc} srcLang="en" label="English" default />}
                      </video>
                    ) : (
                      <div className="p-6 bg-slate-900 text-white flex flex-col items-center justify-center aspect-video gap-2">
                        <Film className="w-8 h-8 text-blue-300" aria-hidden="true" />
                        {vid.externalUrl && (
                          <a
                            href={vid.externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Watch External Video</span>
                          </a>
                        )}
                      </div>
                    )}
                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-2 bg-white">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-bold text-slate-900">{vid.title}</h4>
                          {vttSrc && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <Subtitles className="w-3 h-3" aria-hidden="true" />
                              CC
                            </span>
                          )}
                        </div>
                        {vid.mediaType === 'training_video' && <p className="text-xs font-semibold">Leadership training</p>}
                        {vid.description && <p className="text-xs text-slate-600 mt-1">{vid.description}</p>}
                      </div>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMedia(vid)}
                          aria-label={`Delete video ${vid.title}`}
                          className="self-end text-xs text-red-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : activeTab === 'photos' ? (
          photos.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
              No photos uploaded for {clubName} yet.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {photos.map((photo) => {
                const imgSrc = getPublicMediaUrl(photo.storagePath) || photo.externalUrl;
                return (
                  <figure key={photo.id} className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                    {imgSrc && (
                      <img
                        src={imgSrc}
                        alt={photo.altText}
                        loading="lazy"
                        className="w-full h-40 object-cover"
                      />
                    )}
                    <figcaption className="p-2.5 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800 truncate">{photo.title}</span>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMedia(photo)}
                          aria-label={`Delete photo ${photo.title}`}
                          className="text-red-700 hover:text-red-900 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          )
        ) : !canViewMemberDocs && documents.every((d) => d.visibility !== 'public') ? (
          <div className="text-center py-8 px-4 bg-slate-50 rounded-xl border border-dashed border-slate-200 space-y-1.5">
            <Lock className="w-6 h-6 mx-auto text-slate-400" aria-hidden="true" />
            <p className="text-xs font-semibold text-slate-700">Member & Advisor Access Required</p>
            <p className="text-xs text-slate-500">Sign in with your CUNY account to view {clubName} meeting minutes and club files.</p>
          </div>
        ) : documents.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
            No meeting minutes or documents uploaded for {clubName} yet.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
            {documents.map((doc) => (
              <li key={doc.id} className="p-3.5 bg-white flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 text-blue-800 border border-blue-200">
                      {doc.docType}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      {doc.visibility === 'public' ? <Globe className="w-3 h-3" aria-hidden="true" /> : <Lock className="w-3 h-3" aria-hidden="true" />}
                      {doc.visibility}
                    </span>
                    {doc.meetingDate && <span className="text-[11px] text-slate-500">· {doc.meetingDate}</span>}
                  </div>
                  <p className="text-sm font-semibold text-slate-900 mt-1 truncate">{doc.title}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenDocument(doc)}
                    className="min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>View / Download</span>
                  </button>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => handleDeleteDocument(doc)}
                      aria-label={`Delete document ${doc.title}`}
                      className="min-h-[44px] sm:min-h-0 px-2.5 py-1.5 rounded-lg text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
