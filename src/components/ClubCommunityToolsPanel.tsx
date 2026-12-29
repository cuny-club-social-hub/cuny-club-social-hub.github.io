import React, { useState } from 'react';
import {
  HelpCircle,
  BookOpen,
  MessageSquare,
  FolderOpen,
  BarChart3,
  Megaphone,
  Send,
  Pin,
  Lock,
  Trash2,
  Plus,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  Download,
  MessageCircle,
  Users,
  Edit3
} from 'lucide-react';
import {
  ecosystemStore,
  EcosystemUser,
  SHARED_STUDENT_LIFE_TEMPLATES,
  ForumThread,
} from '../data/ecosystemStore';
import { ClubDiscoveryItem } from '../data/clubDiscoveryData';

export type CommunityToolTab =
  | 'questions'
  | 'blog'
  | 'forums'
  | 'resources'
  | 'analytics'
  | 'broadcasts';

interface ClubCommunityToolsPanelProps {
  club: ClubDiscoveryItem;
  currentUser: EcosystemUser;
  mode: 'officer' | 'member';
  activeSection: CommunityToolTab;
  onNotify?: (msg: string) => void;
}

export function ClubCommunityToolsPanel({
  club,
  currentUser,
  mode,
  activeSection,
  onNotify,
}: ClubCommunityToolsPanelProps) {
  const isOfficer = mode === 'officer';
  const [, setVersion] = useState(0);
  const bump = () => setVersion((v) => v + 1);

  // Questions state
  const [questionFilter, setQuestionFilter] = useState<'All' | 'Waiting for reply' | 'Answered'>('All');
  const [qSubject, setQSubject] = useState('');
  const [qBody, setQBody] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  // Blog state
  const [showBlogComposer, setShowBlogComposer] = useState(false);
  const [editingBlogId, setEditingBlogId] = useState<string | null>(null);
  const [blogTitle, setBlogTitle] = useState('');
  const [blogContent, setBlogContent] = useState('');
  const [blogCoverUrl, setBlogCoverUrl] = useState('');
  const [blogCoverAlt, setBlogCoverAlt] = useState('');
  const [blogTags, setBlogTags] = useState('');
  const [blogStatus, setBlogStatus] = useState<'Draft' | 'Published'>('Published');
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  // Forum state
  const [threadTitle, setThreadTitle] = useState('');
  const [threadTopic, setThreadTopic] = useState<ForumThread['topic']>('Discussion');
  const [threadMessage, setThreadMessage] = useState('');
  const [showNewThread, setShowNewThread] = useState(false);
  const [forumReplyDrafts, setForumReplyDrafts] = useState<Record<string, string>>({});
  const [forumError, setForumError] = useState<string | null>(null);

  // Resources state
  const [resTitle, setResTitle] = useState('');
  const [resDesc, setResDesc] = useState('');
  const [resType, setResType] = useState<'Link' | 'Document'>('Link');
  const [resUrl, setResUrl] = useState('');
  const [showAddResource, setShowAddResource] = useState(false);

  // Broadcast state
  const [bcSubject, setBcSubject] = useState('');
  const [bcPriority, setBcPriority] = useState<'Normal' | 'Important'>('Normal');
  const [bcMessage, setBcMessage] = useState('');
  const [bcShareWhatsapp, setBcShareWhatsapp] = useState(false);

  const notify = (msg: string) => {
    bump();
    onNotify?.(msg);
  };

  // =========================================================================
  // 1. QUESTIONS INBOX (O-05) / ASK THE CLUB (M-04)
  // =========================================================================
  if (activeSection === 'questions') {
    const allQuestions = isOfficer
      ? ecosystemStore.getQuestions(club.clubId)
      : ecosystemStore.getQuestions(club.clubId, currentUser.email);
    const waitingCount = allQuestions.filter((q) => q.status === 'Waiting for reply').length;
    const visibleQuestions = allQuestions.filter(
      (q) => questionFilter === 'All' || q.status === questionFilter
    );

    const handleSubmitQuestion = (e: React.FormEvent) => {
      e.preventDefault();
      if (!qSubject.trim() || !qBody.trim()) return;
      ecosystemStore.submitQuestion({
        clubId: club.clubId,
        clubName: club.name,
        studentName: currentUser.name,
        studentEmail: currentUser.email,
        subject: qSubject.trim(),
        question: qBody.trim(),
      });
      setQSubject('');
      setQBody('');
      notify(`Question sent to ${club.name} officers.`);
    };

    const handleReplyQuestion = (id: string) => {
      const text = (replyDrafts[id] || '').trim();
      if (!text) return;
      ecosystemStore.replyToQuestion(id, text, currentUser.name);
      setReplyDrafts((prev) => ({ ...prev, [id]: '' }));
      notify('Reply sent to student member.');
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
          <div>
            <h4 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-indigo-600" />
              <span>{isOfficer ? `Member Questions Inbox (${waitingCount} Waiting)` : `Ask ${club.name} Officers`}</span>
            </h4>
            <p className="text-xs text-slate-500">
              {isOfficer
                ? 'Answer incoming questions from student members cleanly inside your dashboard.'
                : 'Send questions to club officers of your organization and track their replies right here.'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            {(['All', 'Waiting for reply', 'Answered'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setQuestionFilter(f)}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  questionFilter === f ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {!isOfficer && (
          <form onSubmit={handleSubmitQuestion} className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/50 space-y-3">
            <h5 className="text-xs font-bold text-indigo-950">Ask a New Question</h5>
            <input aria-label="Subject"
              type="text"
              required
              placeholder="Subject (e.g., Prerequisite check or upcoming meeting link)"
              value={qSubject}
              onChange={(e) => setQSubject(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-300 bg-white text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            />
            <textarea aria-label="Write your question for the club"
              rows={2}
              required
              placeholder="Write your question for the club officers..."
              value={qBody}
              onChange={(e) => setQBody(e.target.value)}
              className="w-full p-2.5 rounded-lg border border-slate-300 bg-white text-xs focus:ring-2 focus:ring-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send Question</span>
            </button>
          </form>
        )}

        <div className="space-y-3">
          {visibleQuestions.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
              No questions in this view yet.
            </div>
          ) : (
            visibleQuestions.map((q) => (
              <div key={q.id} className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{q.subject}</div>
                    <div className="text-[11px] text-slate-500">
                      Asked by <strong>{q.studentName}</strong> · {new Date(q.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 ${
                      q.status === 'Answered'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {q.status === 'Answered' ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                    <span>{q.status}</span>
                  </span>
                </div>

                <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-100">{q.question}</p>

                {q.reply && (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1">
                    <div className="font-bold text-emerald-800">
                      Officer Reply ({q.repliedBy}):
                    </div>
                    <p>{q.reply}</p>
                  </div>
                )}

                {isOfficer && (
                  <div className="flex items-center gap-2 pt-1">
                    <input aria-label="Reply to question"
                      type="text"
                      placeholder={q.reply ? 'Update your reply...' : 'Type officer reply...'}
                      value={replyDrafts[q.id] ?? ''}
                      onChange={(e) => setReplyDrafts((p) => ({ ...p, [q.id]: e.target.value }))}
                      className="flex-1 p-2 rounded-lg border border-slate-300 text-xs bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleReplyQuestion(q.id)}
                      className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3 h-3" />
                      <span>Reply</span>
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. BLOG & COMMENTS (O-06 / M-06)
  // =========================================================================
  if (activeSection === 'blog') {
    const posts = ecosystemStore.getBlogPosts(club.clubId, !isOfficer);

    const handleSavePost = (e: React.FormEvent) => {
      e.preventDefault();
      if (!blogTitle.trim() || !blogContent.trim()) return;
      ecosystemStore.saveBlogPost({
        id: editingBlogId || undefined,
        clubId: club.clubId,
        clubName: club.name,
        title: blogTitle.trim(),
        content: blogContent.trim(),
        coverImageUrl: blogCoverUrl.trim() || undefined,
        coverAltText: blogCoverAlt.trim() || undefined,
        tags: blogTags.split(',').map((t) => t.trim()).filter(Boolean),
        status: blogStatus,
        authorName: currentUser.name,
      });
      setShowBlogComposer(false);
      setEditingBlogId(null);
      setBlogTitle('');
      setBlogContent('');
      setBlogCoverUrl('');
      setBlogCoverAlt('');
      setBlogTags('');
      notify(blogStatus === 'Published' ? 'Blog post published!' : 'Blog draft saved.');
    };

    const handleAddComment = (postId: string) => {
      const text = (commentDrafts[postId] || '').trim();
      if (!text) return;
      ecosystemStore.addBlogComment(postId, {
        authorName: currentUser.name,
        authorEmail: currentUser.email,
        text,
      });
      setCommentDrafts((p) => ({ ...p, [postId]: '' }));
      notify('Comment added to blog post.');
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
          <div>
            <h4 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-indigo-600" />
              <span>{club.name} Blog &amp; Stories</span>
            </h4>
            <p className="text-xs text-slate-500">
              {isOfficer
                ? 'Write drafts or publish stories with tags, cover image alt text, and comment moderation.'
                : 'Read published club stories and share comments with fellow members.'}
            </p>
          </div>
          {isOfficer && (
            <button
              type="button"
              onClick={() => {
                setEditingBlogId(null);
                setShowBlogComposer(!showBlogComposer);
              }}
              className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showBlogComposer ? 'Cancel' : 'New Blog Post'}</span>
            </button>
          )}
        </div>

        {isOfficer && showBlogComposer && (
          <form onSubmit={handleSavePost} className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input aria-label="Article Title"
                type="text"
                required
                placeholder="Article Title *"
                value={blogTitle}
                onChange={(e) => setBlogTitle(e.target.value)}
                className="sm:col-span-2 p-2 rounded-lg border border-slate-300 bg-white text-xs"
              />
              <select aria-label="Article status"
                value={blogStatus}
                onChange={(e) => setBlogStatus(e.target.value as 'Draft' | 'Published')}
                className="p-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
              >
                <option value="Published">Publish Immediately</option>
                <option value="Draft">Save as Draft</option>
              </select>
            </div>
            <textarea aria-label="Write your article or event recap"
              rows={3}
              required
              placeholder="Write your article or event recap..."
              value={blogContent}
              onChange={(e) => setBlogContent(e.target.value)}
              className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input aria-label="Cover Image URL (optional)"
                type="url"
                placeholder="Cover Image URL (optional)"
                value={blogCoverUrl}
                onChange={(e) => setBlogCoverUrl(e.target.value)}
                className="p-2 rounded-lg border border-slate-300 bg-white text-xs"
              />
              <input aria-label="Cover Alt Text"
                type="text"
                placeholder="Cover Alt Text (for accessibility)"
                value={blogCoverAlt}
                onChange={(e) => setBlogCoverAlt(e.target.value)}
                className="p-2 rounded-lg border border-slate-300 bg-white text-xs"
              />
              <input aria-label="Tags (comma separated)"
                type="text"
                placeholder="Tags (comma separated)"
                value={blogTags}
                onChange={(e) => setBlogTags(e.target.value)}
                className="p-2 rounded-lg border border-slate-300 bg-white text-xs"
              />
            </div>
            <button
              type="submit"
              className="on-dark px-4 py-2 rounded-lg bg-[#0033A1] hover:bg-[#011D49] text-white text-xs font-bold cursor-pointer"
            >
              {blogStatus === 'Published' ? 'Publish Post' : 'Save Draft'}
            </button>
          </form>
        )}

        <div className="space-y-4">
          {posts.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
              No published stories yet.
            </div>
          ) : (
            posts.map((post) => (
              <article key={post.id} className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h5 className="text-sm font-bold text-slate-900">{post.title}</h5>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          post.status === 'Published' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {post.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      By {post.authorName} · {new Date(post.updatedAt).toLocaleDateString()}
                    </div>
                  </div>
                  {isOfficer && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBlogId(post.id);
                          setBlogTitle(post.title);
                          setBlogContent(post.content);
                          setBlogCoverUrl(post.coverImageUrl || '');
                          setBlogCoverAlt(post.coverAltText || '');
                          setBlogTags(post.tags.join(', '));
                          setBlogStatus(post.status);
                          setShowBlogComposer(true);
                        }}
                        className="px-2 py-1 rounded-md border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          ecosystemStore.deleteBlogPost(post.id);
                          notify('Deleted blog post.');
                        }}
                        className="p-1 rounded-md text-red-500 hover:bg-red-50 cursor-pointer"
                        aria-label="Delete blog post"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {post.coverImageUrl && (
                  <img
                    src={post.coverImageUrl}
                    alt={post.coverAltText || post.title}
                    className="w-full max-h-48 object-cover rounded-lg border border-slate-200"
                  />
                )}
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{post.content}</p>
                {post.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {post.tags.map((tag, i) => (
                      <span key={i} className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Member Comments Section (M-06) */}
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="text-[11px] font-bold text-slate-700">
                    Comments ({post.comments.length})
                  </div>
                  {post.comments.map((cmt) => (
                    <div key={cmt.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex items-start justify-between gap-2 text-xs">
                      <div>
                        <span className="font-bold text-slate-900">{cmt.authorName}: </span>
                        <span className="text-slate-700">{cmt.text}</span>
                      </div>
                      {isOfficer && (
                        <button
                          type="button"
                          onClick={() => {
                            ecosystemStore.deleteBlogComment(post.id, cmt.id);
                            notify('Comment removed.');
                          }}
                          className="text-red-500 hover:text-red-700 p-0.5 cursor-pointer"
                          title="Delete comment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  {post.status === 'Published' && (
                    <div className="flex items-center gap-2 pt-1">
                      <input aria-label="Add a comment"
                        type="text"
                        placeholder="Add a comment..."
                        value={commentDrafts[post.id] ?? ''}
                        onChange={(e) => setCommentDrafts((p) => ({ ...p, [post.id]: e.target.value }))}
                        className="flex-1 p-2 rounded-lg border border-slate-300 text-xs bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddComment(post.id)}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Post Comment
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 3. CLUB FORUMS (O-07 / M-05)
  // =========================================================================
  if (activeSection === 'forums') {
    const threads = ecosystemStore.getForumThreads(club.clubId);

    const handleCreateThread = async (e: React.FormEvent) => {
      e.preventDefault();
      setForumError(null);
      if (!threadTitle.trim() || !threadMessage.trim()) {
        setForumError('Add a title and message to post.');
        return;
      }
      if (!await ecosystemStore.publishForumThread({
        clubId: club.clubId,
        title: threadTitle.trim(),
        topic: threadTopic,
        message: threadMessage.trim(),
        authorName: currentUser.name,
        authorEmail: currentUser.email,
      })) return setForumError('Could not save changes. Check your connection and access, then try again.');
      setThreadTitle('');
      setThreadMessage('');
      setShowNewThread(false);
      notify('Forum thread posted.');
    };

    const handlePostReply = async (threadId: string) => {
      setForumError(null);
      const msg = (forumReplyDrafts[threadId] || '').trim();
      if (!msg) {
        setForumError('Write a reply first.');
        return;
      }
      const res = await ecosystemStore.publishForumReply(threadId, {
        authorName: currentUser.name,
        authorEmail: currentUser.email,
        message: msg,
      });
      if (!res.success) {
        setForumError(res.error || 'Unable to reply.');
        return;
      }
      setForumReplyDrafts((p) => ({ ...p, [threadId]: '' }));
      notify('Reply posted to thread.');
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
          <div>
            <h4 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-indigo-600" />
              <span>{club.name} Discussion Forums</span>
            </h4>
            <p className="text-xs text-slate-500">
              {isOfficer
                ? 'Start discussions, pin key threads, lock topics, and moderate replies.'
                : 'Start threads and collaborate directly with other members of this club.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewThread(!showNewThread)}
            className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showNewThread ? 'Cancel' : 'Start Thread'}</span>
          </button>
        </div>

        <button type="button" className="text-sm underline" onClick={async()=>{
          setForumError(null);
          if (!await ecosystemStore.refreshHub()) setForumError('Could not refresh discussions. Please try again.');
          else notify('Discussions refreshed.');
        }}>Refresh discussions</button>
        {forumError && (
          <div role="alert" className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">{forumError}</div>
        )}

        {showNewThread && (
          <form onSubmit={handleCreateThread} className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input aria-label="Thread Title"
                type="text"
                required
                placeholder="Thread Title *"
                value={threadTitle}
                onChange={(e) => setThreadTitle(e.target.value)}
                className="sm:col-span-2 p-2 rounded-lg border border-slate-300 bg-white text-xs"
              />
              <select aria-label="Thread topic"
                value={threadTopic}
                onChange={(e) => setThreadTopic(e.target.value as ForumThread['topic'])}
                className="p-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
              >
                <option value="Discussion">Discussion</option>
                <option value="Question">Question</option>
                <option value="Resource Share">Resource Share</option>
                <option value="Event Ideas">Event Ideas</option>
              </select>
            </div>
            <textarea aria-label="Write your message"
              rows={2}
              required
              placeholder="Write your message..."
              value={threadMessage}
              onChange={(e) => setThreadMessage(e.target.value)}
              className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs"
            />
            <button
              type="submit"
              className="on-dark px-4 py-2 rounded-lg bg-[#0033A1] hover:bg-[#011D49] text-white text-xs font-bold cursor-pointer"
            >
              Post Thread
            </button>
          </form>
        )}

        <div className="space-y-3">
          {threads.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
              No forum threads yet for {club.name}. Start the first conversation above!
            </div>
          ) : (
            threads.map((thread) => (
              <div key={thread.id} className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {thread.pinned && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold flex items-center gap-1">
                          <Pin className="w-2.5 h-2.5" /> Pinned
                        </span>
                      )}
                      {thread.locked && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" /> Locked
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                        {thread.topic}
                      </span>
                      <h5 className="text-sm font-bold text-slate-900">{thread.title}</h5>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Started by <strong>{thread.authorName}</strong> · {new Date(thread.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isOfficer && (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!await ecosystemStore.togglePinForumThread(thread.id)) return setForumError('Could not save changes. Check your connection and access, then try again.');
                            notify(thread.pinned ? 'Thread unpinned.' : 'Thread pinned.');
                          }}
                          className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                        >
                          {thread.pinned ? 'Unpin' : 'Pin'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!await ecosystemStore.toggleLockForumThread(thread.id)) return setForumError('Could not save changes. Check your connection and access, then try again.');
                            notify(thread.locked ? 'Thread unlocked.' : 'Thread locked.');
                          }}
                          className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                        >
                          {thread.locked ? 'Unlock' : 'Lock'}
                        </button>
                      </>
                    )}
                    {!isOfficer && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!await ecosystemStore.reportForumThread(thread.id)) return setForumError('Could not save changes. Check your connection and access, then try again.');
                          notify('Reported thread to club moderators.');
                        }}
                        className="px-2 py-1 rounded border border-slate-200 hover:bg-red-50 text-slate-500 hover:text-red-700 text-[11px] flex items-center gap-1 cursor-pointer"
                      >
                        <Flag className="w-3 h-3" /> {thread.reported ? 'Reported' : 'Report'}
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-100">{thread.message}</p>

                <div className="space-y-2 pl-3 border-l-2 border-indigo-100">
                  {thread.replies.map((rep) => {
                    const isOwn = rep.authorEmail.toLowerCase() === currentUser.email.toLowerCase();
                    return (
                      <div key={rep.id} className="p-2.5 rounded-lg bg-slate-50/80 border border-slate-100 flex items-start justify-between gap-2 text-xs">
                        <div>
                          <span className="font-bold text-slate-900">{rep.authorName}</span>
                          <span className="text-[10px] text-slate-400 ml-1.5">
                            {new Date(rep.createdAt).toLocaleDateString()}
                          </span>
                          <p className="text-slate-700 mt-0.5">{rep.message}</p>
                        </div>
                        {(isOfficer || isOwn) && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!await ecosystemStore.deleteForumReply(thread.id, rep.id)) return setForumError('Could not save changes. Check your connection and access, then try again.');
                              notify('Forum reply deleted.');
                            }}
                            className="p-1 text-red-500 hover:bg-red-50 rounded cursor-pointer"
                            title="Delete reply"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {!thread.locked && (
                    <div className="flex items-center gap-2 pt-1">
                      <input aria-label="Write a reply"
                        type="text"
                        placeholder="Write a reply..."
                        value={forumReplyDrafts[thread.id] ?? ''}
                        onChange={(e) => setForumReplyDrafts((p) => ({ ...p, [thread.id]: e.target.value }))}
                        className="flex-1 p-2 rounded-lg border border-slate-300 text-xs bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handlePostReply(thread.id)}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Reply
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 4. CLUB RESOURCES (O-10 / M-07)
  // =========================================================================
  if (activeSection === 'resources') {
    const clubResources = ecosystemStore.getClubResources(club.clubId);

    const handleAddResource = (e: React.FormEvent) => {
      e.preventDefault();
      if (!resTitle.trim() || !resUrl.trim()) return;
      ecosystemStore.addClubResource({
        clubId: club.clubId,
        title: resTitle.trim(),
        description: resDesc.trim() || `Shared resource for ${club.name} members.`,
        resourceType: resType,
        urlOrRef: resUrl.trim(),
        addedBy: currentUser.name,
      });
      setResTitle('');
      setResDesc('');
      setResUrl('');
      setShowAddResource(false);
      notify(`Added resource for ${club.name} members.`);
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
          <div>
            <h4 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FolderOpen className="w-4 h-4 text-indigo-600" />
              <span>{club.name} Resources &amp; Templates</span>
            </h4>
            <p className="text-xs text-slate-500">
              {isOfficer
                ? 'Share slides, guides, or links strictly for members of your club.'
                : `Member resources shared by ${club.name} officers plus Student Life handbooks.`}
            </p>
          </div>
          {isOfficer && (
            <button
              type="button"
              onClick={() => setShowAddResource(!showAddResource)}
              className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddResource ? 'Cancel' : 'Add Club Resource'}</span>
            </button>
          )}
        </div>

        {isOfficer && showAddResource && (
          <form onSubmit={handleAddResource} className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input aria-label="Resource Title"
                type="text"
                required
                placeholder="Resource Title *"
                value={resTitle}
                onChange={(e) => setResTitle(e.target.value)}
                className="sm:col-span-2 p-2 rounded-lg border border-slate-300 bg-white text-xs"
              />
              <select aria-label="Resource type"
                value={resType}
                onChange={(e) => setResType(e.target.value as 'Link' | 'Document')}
                className="p-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
              >
                <option value="Link">Web / Drive Link</option>
                <option value="Document">Document / Deck Reference</option>
              </select>
            </div>
            <input aria-label="URL"
              type="url"
              required
              placeholder="URL (e.g. https://openlab.sps.cuny.edu/... or Google Drive link)"
              value={resUrl}
              onChange={(e) => setResUrl(e.target.value)}
              className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs"
            />
            <input aria-label="Brief description for members"
              type="text"
              placeholder="Brief description for members..."
              value={resDesc}
              onChange={(e) => setResDesc(e.target.value)}
              className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs"
            />
            <button
              type="submit"
              className="on-dark px-4 py-2 rounded-lg bg-[#0033A1] hover:bg-[#011D49] text-white text-xs font-bold cursor-pointer"
            >
              Save Resource
            </button>
          </form>
        )}

        <div className="space-y-2.5">
          <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Club-Specific Resources ({clubResources.length})
          </h5>
          {clubResources.length === 0 ? (
            <div className="p-6 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
              No custom resources uploaded for {club.name} yet.
            </div>
          ) : (
            clubResources.map((item) => (
              <div key={item.id} className="p-3.5 rounded-xl border border-slate-200 bg-white shadow-xs flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                      {item.resourceType}
                    </span>
                    <span className="text-xs font-bold text-slate-900">{item.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-600">{item.description}</p>
                  <div className="text-[10px] text-slate-400">Added by {item.addedBy}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={item.urlOrRef}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${item.title}`}
                    className="on-dark px-3 py-1.5 rounded-lg bg-[#0033A1] hover:bg-[#011D49] text-white text-xs font-bold flex items-center gap-1"
                  >
                    <span>Open</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  {isOfficer && (
                    <button
                      type="button"
                      onClick={() => {
                        ecosystemStore.deleteClubResource(item.id);
                        notify('Resource deleted.');
                      }}
                      aria-label={`Delete ${item.title}`}
                      className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 cursor-pointer"
                      title="Delete resource"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="space-y-2.5 pt-2 border-t border-slate-200">
          <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Shared Student Life Templates &amp; Guides
          </h5>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {SHARED_STUDENT_LIFE_TEMPLATES.map((tpl) => (
              <div key={tpl.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-900">{tpl.title}</div>
                  <p className="text-[11px] text-slate-500 mt-0.5">{tpl.description}</p>
                </div>
                <a
                  href={tpl.urlOrRef}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${tpl.title}`}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center gap-1 shrink-0"
                >
                  <span>Open</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 5. EVENT ANALYTICS (O-11)
  // =========================================================================
  if (activeSection === 'analytics') {
    const clubEvents = ecosystemStore.getClubEvents(club.clubId).filter((ev) => isEventUpcoming(ev));
    const clubRsvps = ecosystemStore.getClubRsvps(club.clubId);
    const inPersonTotal = clubRsvps.filter((r) => r.mode === 'In-Person').length;
    const onlineTotal = clubRsvps.filter((r) => r.mode === 'Online').length;
    const checkedInTotal = clubRsvps.filter((r) => r.checkedIn).length;

    const handleDownloadAnalyticsCsv = () => {
      const csv = ecosystemStore.exportEventAnalyticsCsv(club.clubId);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${club.clubId}-event-analytics.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      notify(`Exported ${club.shortCode} event analytics CSV.`);
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
          <div>
            <h4 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-600" />
              <span>{club.name} Event &amp; RSVP Analytics</span>
            </h4>
            <p className="text-xs text-slate-500">
              Live RSVP and attendance breakdown scoped exclusively to {club.name}.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadAnalyticsCsv}
            className="on-dark px-3.5 py-2 rounded-lg bg-[#0033A1] hover:bg-[#011D49] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start"
          >
            <Download className="w-3.5 h-3.5 text-[#FFB71B]" />
            <span>Export CSV</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
            <div className="text-[10px] font-bold uppercase text-slate-500">Scheduled Events</div>
            <div className="text-xl font-black text-slate-900 mt-0.5">{clubEvents.length}</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
            <div className="text-[10px] font-bold uppercase text-slate-500">Total RSVPs</div>
            <div className="text-xl font-black text-indigo-700 mt-0.5">{clubRsvps.length}</div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
            <div className="text-[10px] font-bold uppercase text-slate-500">Online / In-Person</div>
            <div className="text-xl font-black text-slate-900 mt-0.5">
              {onlineTotal} / {inPersonTotal}
            </div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 bg-white">
            <div className="text-[10px] font-bold uppercase text-slate-500">Checked-In Attendance</div>
            <div className="text-xl font-black text-emerald-700 mt-0.5">{checkedInTotal}</div>
          </div>
        </div>

        <div className="space-y-3">
          {clubEvents.map((ev) => {
            const evRsvps = ecosystemStore.getEventRsvps(ev.eventId);
            return (
              <div key={ev.eventId} className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{ev.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {ev.date} · {ev.time} · {ev.format}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 font-bold">
                      {evRsvps.length} RSVP{evRsvps.length === 1 ? '' : 's'}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-bold">
                      {evRsvps.filter((r) => r.checkedIn).length} Attended
                    </span>
                  </div>
                </div>

                {evRsvps.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                    {evRsvps.map((rsvp) => (
                      <button
                        key={rsvp.id}
                        type="button"
                        onClick={() => {
                          ecosystemStore.toggleRsvpCheckIn(rsvp.id);
                          notify(`Updated check-in status for ${rsvp.userName}.`);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer flex items-center gap-1 ${
                          rsvp.checkedIn
                            ? 'bg-emerald-100 border-emerald-300 text-emerald-900'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Users className="w-3 h-3" />
                        <span>{rsvp.userName} ({rsvp.mode})</span>
                        <span>{rsvp.checkedIn ? '✓ Checked In' : '· Check In'}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 6. MEMBER BROADCASTS (O-12)
  // =========================================================================
  const broadcasts = ecosystemStore.getBroadcasts(club.clubId);
  const socials = ecosystemStore.getClubSocials(club.clubId);

  const handleSendBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bcSubject.trim() || !bcMessage.trim()) return;
    ecosystemStore.sendBroadcast({
      clubId: club.clubId,
      clubName: club.name,
      subject: bcSubject.trim(),
      priority: bcPriority,
      message: bcMessage.trim(),
      shareToWhatsapp: bcShareWhatsapp,
      sentBy: currentUser.name,
    });
    setBcSubject('');
    setBcMessage('');
    notify(`Broadcast sent to all ${club.name} members!`);
  };

  return (
    <div className="space-y-4">
      <div className="pb-2 border-b border-slate-200">
        <h4 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Megaphone className="w-4 h-4 text-indigo-600" />
          <span>{club.name} Member Messaging Center</span>
        </h4>
        <p className="text-xs text-slate-500">
          {isOfficer
            ? 'Send broadcasts that immediately appear inside every club member dashboard.'
            : `Latest broadcasts from ${club.name} leadership.`}
        </p>
      </div>

      {isOfficer && (
        <form onSubmit={handleSendBroadcast} className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input aria-label="Broadcast Subject"
              type="text"
              required
              placeholder="Broadcast Subject *"
              value={bcSubject}
              onChange={(e) => setBcSubject(e.target.value)}
              className="sm:col-span-2 p-2 rounded-lg border border-slate-300 bg-white text-xs"
            />
            <select aria-label="Broadcast priority"
              value={bcPriority}
              onChange={(e) => setBcPriority(e.target.value as 'Normal' | 'Important')}
              className="p-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
            >
              <option value="Normal">Normal Priority</option>
              <option value="Important">Important Alert</option>
            </select>
          </div>
          <textarea aria-label="Write announcement for all club members"
            rows={2}
            required
            placeholder="Write announcement for all club members..."
            value={bcMessage}
            onChange={(e) => setBcMessage(e.target.value)}
            className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs text-slate-700 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={bcShareWhatsapp}
                onChange={(e) => setBcShareWhatsapp(e.target.checked)}
              />
              <span>Include &quot;Share to WhatsApp&quot; action link</span>
            </label>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send Broadcast</span>
            </button>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {broadcasts.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
            No member broadcasts sent yet.
          </div>
        ) : (
          broadcasts.map((bc) => {
            const waShareText = encodeURIComponent(`[${bc.clubName}] ${bc.subject}: ${bc.message}`);
            return (
              <div key={bc.id} className="p-4 rounded-xl border border-slate-200 bg-white shadow-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        bc.priority === 'Important' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {bc.priority}
                    </span>
                    <span className="text-sm font-bold text-slate-900">{bc.subject}</span>
                  </div>
                  <span className="text-[10px] text-slate-400">{new Date(bc.createdAt).toLocaleDateString()}</span>
                </div>
                <p className="text-xs text-slate-700">{bc.message}</p>
                <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
                  <span>Sent by {bc.sentBy}</span>
                  {(bc.shareToWhatsapp || socials.whatsapp) && (
                    <a
                      href={`https://wa.me/?text=${waShareText}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F7A3E] hover:bg-[#0B6131] text-white font-bold text-[11px]"
                    >
                      <MessageCircle className="w-3 h-3" />
                      <span>Share to WhatsApp</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
