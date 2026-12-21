import React, { useState, useEffect, useRef } from 'react';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  Plus,
  Trash2,
  Calendar,
  User,
  GripVertical,
  ChevronLeft,
  ChevronRight,
  Filter,
  Search,
  Sparkles,
  ArrowRight,
  ClipboardList,
  Eye,
  Check,
  X
} from 'lucide-react';
import {
  ecosystemStore,
  ClubLeaderTask,
  TaskColumnStatus,
  EcosystemUser
} from '../data/ecosystemStore';

interface ClubLeaderTasksBoardProps {
  clubId: string;
  clubName: string;
  currentUser: EcosystemUser;
  onNotification?: (msg: string) => void;
}

const COLUMN_KEYS: TaskColumnStatus[] = ['todo', 'in_progress', 'review', 'done'];

interface ColumnMeta {
  id: TaskColumnStatus;
  title: string;
  subtitle: string;
  badgeClass: string;
  borderClass: string;
  headerBg: string;
  icon: React.ComponentType<{ className?: string }>;
}

const COLUMNS: ColumnMeta[] = [
  {
    id: 'todo',
    title: 'To Do',
    subtitle: 'Backlog & Action Items',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-200',
    borderClass: 'border-blue-300',
    headerBg: 'bg-gradient-to-r from-blue-50 to-indigo-50/50',
    icon: ClipboardList,
  },
  {
    id: 'in_progress',
    title: 'In Progress',
    subtitle: 'Active Workstreams',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
    borderClass: 'border-amber-300',
    headerBg: 'bg-gradient-to-r from-amber-50 to-orange-50/50',
    icon: Clock,
  },
  {
    id: 'review',
    title: 'Under Review',
    subtitle: 'Officer & Admin Sign-off',
    badgeClass: 'bg-purple-100 text-purple-900 border-purple-200',
    borderClass: 'border-purple-300',
    headerBg: 'bg-gradient-to-r from-purple-50 to-fuchsia-50/50',
    icon: Eye,
  },
  {
    id: 'done',
    title: 'Completed',
    subtitle: 'Archived Deliverables',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    borderClass: 'border-emerald-300',
    headerBg: 'bg-gradient-to-r from-emerald-50 to-teal-50/50',
    icon: CheckCircle2,
  },
];

export function ClubLeaderTasksBoard({
  clubId,
  clubName,
  currentUser,
  onNotification,
}: ClubLeaderTasksBoardProps) {
  const [tasks, setTasks] = useState<ClubLeaderTask[]>(() => ecosystemStore.getClubTasks(clubId));
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskColumnStatus | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [assignedToMeOnly, setAssignedToMeOnly] = useState(false);

  // New Task Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDescription, setNewTaskDescription] = useState('');
  const [newTaskAssignee, setNewTaskAssignee] = useState(currentUser?.name || '');
  const [newTaskPriority, setNewTaskPriority] = useState<'Low' | 'Medium' | 'High'>('Medium');
  const [newTaskCategory, setNewTaskCategory] = useState<ClubLeaderTask['category']>('Event Operations');
  const [newTaskDueDate, setNewTaskDueDate] = useState('2026-12-10');
  const [newTaskColumn, setNewTaskColumn] = useState<TaskColumnStatus>('todo');

  const loadTasks = () => {
    setTasks(ecosystemStore.getClubTasks(clubId));
  };

  useEffect(() => {
    loadTasks();
    const unsub = ecosystemStore.subscribe(() => {
      loadTasks();
    });
    return () => unsub();
  }, [clubId]);

  // Drag and Drop Handlers (HTML5)
  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, taskId: string) => {
    e.dataTransfer.setData('text/plain', taskId);
    e.dataTransfer.effectAllowed = 'move';
    setDraggingTaskId(taskId);
  };

  const handleDragEnd = () => {
    setDraggingTaskId(null);
    setDragOverColumn(null);
  };

  // Touch Drag-and-Drop Implementation for Mobile Safari & Touchscreens
  const touchState = useRef<{
    taskId: string | null;
    startX: number;
    startY: number;
    isDragging: boolean;
  }>({ taskId: null, startX: 0, startY: 0, isDragging: false });

  const handleTouchStart = (e: React.TouchEvent, taskId: string) => {
    const touch = e.touches[0];
    touchState.current = {
      taskId,
      startX: touch.clientX,
      startY: touch.clientY,
      isDragging: false,
    };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchState.current.taskId) return;
    const touch = e.touches[0];
    const dx = Math.abs(touch.clientX - touchState.current.startX);
    const dy = Math.abs(touch.clientY - touchState.current.startY);

    // Enter drag mode if moved more than 8px
    if (dx > 8 || dy > 8) {
      if (!touchState.current.isDragging) {
        touchState.current.isDragging = true;
        setDraggingTaskId(touchState.current.taskId);
      }

      // Identify column element under current finger position
      const targetEl = document.elementFromPoint(touch.clientX, touch.clientY);
      const colEl = targetEl?.closest('[data-column-id]');
      if (colEl) {
        const colId = colEl.getAttribute('data-column-id') as TaskColumnStatus | null;
        if (colId && colId !== dragOverColumn) {
          setDragOverColumn(colId);
        }
      }
    }
  };

  const handleTouchEnd = () => {
    if (touchState.current.isDragging && touchState.current.taskId && dragOverColumn) {
      ecosystemStore.moveClubTask(touchState.current.taskId, dragOverColumn);
      const colMeta = COLUMNS.find((c) => c.id === dragOverColumn);
      onNotification?.(`Task moved to "${colMeta?.title || dragOverColumn}".`);
    }
    touchState.current = { taskId: null, startX: 0, startY: 0, isDragging: false };
    setDraggingTaskId(null);
    setDragOverColumn(null);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>, columnId: TaskColumnStatus) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverColumn !== columnId) {
      setDragOverColumn(columnId);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget === e.target) {
      setDragOverColumn(null);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>, targetStatus: TaskColumnStatus) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain') || draggingTaskId;
    if (taskId) {
      ecosystemStore.moveClubTask(taskId, targetStatus);
      const colMeta = COLUMNS.find((c) => c.id === targetStatus);
      onNotification?.(`Task moved to "${colMeta?.title || targetStatus}".`);
    }
    setDraggingTaskId(null);
    setDragOverColumn(null);
  };

  // Mobile Step Move (Tap ← or →)
  const handleStepMove = (taskId: string, currentStatus: TaskColumnStatus, direction: -1 | 1) => {
    const currentIndex = COLUMN_KEYS.indexOf(currentStatus);
    const nextIndex = currentIndex + direction;
    if (nextIndex >= 0 && nextIndex < COLUMN_KEYS.length) {
      const targetStatus = COLUMN_KEYS[nextIndex];
      ecosystemStore.moveClubTask(taskId, targetStatus);
      const colMeta = COLUMNS.find((c) => c.id === targetStatus);
      onNotification?.(`Task moved to "${colMeta?.title || targetStatus}".`);
    }
  };

  const handleQuickStatusChange = (taskId: string, targetStatus: TaskColumnStatus) => {
    ecosystemStore.moveClubTask(taskId, targetStatus);
    const colMeta = COLUMNS.find((c) => c.id === targetStatus);
    onNotification?.(`Task moved to "${colMeta?.title || targetStatus}".`);
  };

  const handleDeleteTask = (taskId: string, title: string) => {
    if (window.confirm(`Delete deliverable "${title}"?`)) {
      ecosystemStore.deleteClubTask(taskId);
      onNotification?.(`Deleted task "${title}".`);
    }
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;

    ecosystemStore.addClubTask({
      clubId,
      title: newTaskTitle.trim(),
      description: newTaskDescription.trim(),
      assigneeName: newTaskAssignee.trim() || currentUser?.name || 'Executive Officer',
      priority: newTaskPriority,
      category: newTaskCategory,
      dueDate: newTaskDueDate || '2026-12-15',
      status: newTaskColumn,
    });

    onNotification?.(`Created deliverable "${newTaskTitle.trim()}".`);
    setNewTaskTitle('');
    setNewTaskDescription('');
    setShowCreateModal(false);
  };

  // Filter tasks
  const filteredTasks = tasks.filter((t) => {
    const matchesQuery =
      t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.description && t.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
      t.assigneeName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = categoryFilter === 'All' || t.category === categoryFilter;
    const matchesMine =
      !assignedToMeOnly ||
      t.assigneeName.trim().toLowerCase() === (currentUser?.name || '').trim().toLowerCase();
    return matchesQuery && matchesCategory && matchesMine;
  });

  return (
    <div className="flex flex-col gap-4">
      {/* Board Controls & Statistics Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 sm:p-4 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          {/* Search Input */}
          <div className="relative min-w-[200px] sm:min-w-[260px] flex-1 sm:flex-initial">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input aria-label="Filter tasks or assignees"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter tasks or assignees..."
              className="w-full pl-8.5 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:bg-white transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Category Filter */}
          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400 hidden sm:inline" />
            <select aria-label="Filter by task category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-400 cursor-pointer"
            >
              <option value="All">All Categories ({tasks.length})</option>
              <option value="Event Operations">Event Operations</option>
              <option value="Communications">Communications</option>
              <option value="Finance & Governance">Finance & Governance</option>
              <option value="Outreach">Outreach</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setAssignedToMeOnly(!assignedToMeOnly)}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
              assignedToMeOnly
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Assigned to me
          </button>
        </div>

        {/* Action Button: Add Task */}
        <div className="flex items-center justify-between sm:justify-end gap-2">
          <div className="text-[11px] text-slate-500 font-medium">
            <span>{tasks.filter((t) => t.status === 'done').length}/{tasks.length} Done</span>
          </div>

          <button
            type="button"
            onClick={() => {
              setNewTaskColumn('todo');
              setShowCreateModal(true);
            }}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Action Item</span>
          </button>
        </div>
      </div>

      {/* Helpful Drag Instruction Pill */}
      <div className="flex items-center justify-between px-1 text-[11px] text-slate-500 font-medium">
        <span className="flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
          <span>
            <strong>Interactive Kanban Board:</strong> Drag cards between columns, or use the <strong>← / →</strong> arrows on mobile.
          </span>
        </span>
        <span className="text-[10px] text-slate-400 hidden sm:inline">
          Workspace Scoped: {clubName}
        </span>
      </div>

      {/* Kanban Board Columns Container */}
      {/* Uses horizontal scroll snap on mobile screens for smooth swiping, responsive grid on desktop */}
      <div className="flex lg:grid lg:grid-cols-4 gap-3 sm:gap-4 overflow-x-auto pb-4 pt-1 snap-x snap-mandatory no-scrollbar min-h-[460px]">
        {COLUMNS.map((column) => {
          const colTasks = filteredTasks.filter((t) => t.status === column.id);
          const isOver = dragOverColumn === column.id;
          const ColIcon = column.icon;

          return (
            <div
              key={column.id}
              data-column-id={column.id}
              onDragOver={(e) => handleDragOver(e, column.id)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, column.id)}
              className={`w-[85vw] sm:w-[320px] lg:w-auto shrink-0 snap-start flex flex-col bg-slate-50/80 rounded-2xl border transition-all duration-200 ${
                isOver
                  ? 'border-indigo-500 bg-indigo-50/50 ring-2 ring-indigo-400/40 shadow-md'
                  : 'border-slate-200 shadow-2xs hover:border-slate-300'
              }`}
            >
              {/* Column Header */}
              <div className={`p-3 sm:p-3.5 rounded-t-2xl border-b border-slate-200/80 ${column.headerBg} flex items-center justify-between`}>
                <div className="flex items-center gap-2 min-w-0">
                  <div className="p-1 rounded-md bg-white shadow-2xs border border-slate-200/60">
                    <ColIcon className="w-3.5 h-3.5 text-slate-700" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-xs font-bold text-slate-900 truncate">
                        {column.title}
                      </h3>
                      <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold border ${column.badgeClass}`}>
                        {colTasks.length}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 truncate hidden sm:block">
                      {column.subtitle}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setNewTaskColumn(column.id);
                    setShowCreateModal(true);
                  }}
                  className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-white transition-colors cursor-pointer"
                  title={`Add deliverable to ${column.title}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Tasks Drop Zone & List */}
              <div className="p-2 sm:p-2.5 flex-1 flex flex-col gap-2.5 overflow-y-auto max-h-[600px]">
                {colTasks.length === 0 ? (
                  <div
                    className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors flex flex-col items-center justify-center min-h-[140px] ${
                      isOver
                        ? 'border-indigo-400 bg-indigo-100/40 text-indigo-700'
                        : 'border-slate-200 text-slate-400 bg-white/40'
                    }`}
                  >
                    <p className="text-xs font-medium">
                      {isOver ? 'Drop task to assign here' : 'No tasks in this lane'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setNewTaskColumn(column.id);
                        setShowCreateModal(true);
                      }}
                      className="mt-2 text-[11px] text-indigo-600 font-bold hover:underline cursor-pointer"
                    >
                      + Add Action Item
                    </button>
                  </div>
                ) : (
                  colTasks.map((task) => {
                    const isDragging = draggingTaskId === task.id;
                    const colIndex = COLUMN_KEYS.indexOf(task.status);
                    const canMoveLeft = colIndex > 0;
                    const canMoveRight = colIndex < COLUMN_KEYS.length - 1;

                    return (
                      <div
                        key={task.id}
                        draggable={true}
                        onDragStart={(e) => handleDragStart(e, task.id)}
                        onDragEnd={handleDragEnd}
                        onTouchStart={(e) => handleTouchStart(e, task.id)}
                        onTouchMove={handleTouchMove}
                        onTouchEnd={handleTouchEnd}
                        className={`group bg-white rounded-xl p-3 border border-slate-200 shadow-2xs hover:shadow-md transition-all duration-150 cursor-grab active:cursor-grabbing flex flex-col gap-2 relative ${
                          isDragging
                            ? 'opacity-40 scale-95 border-dashed border-2 border-indigo-400 rotate-1'
                            : 'hover:border-indigo-200'
                        }`}
                      >
                        {/* Drag Handle & Top Category / Priority Row */}
                        <div className="flex items-center justify-between gap-1.5 text-[10px]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="cursor-grab text-slate-300 group-hover:text-indigo-400 transition-colors">
                              <GripVertical className="w-3.5 h-3.5" />
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold truncate max-w-[120px]">
                              {task.category}
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            <span
                              className={`px-1.5 py-0.5 rounded font-bold uppercase text-[9px] ${
                                task.priority === 'High'
                                  ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                  : task.priority === 'Medium'
                                  ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                  : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              }`}
                            >
                              {task.priority}
                            </span>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteTask(task.id, task.title);
                              }}
                              className="text-slate-300 hover:text-red-500 p-0.5 rounded transition-colors opacity-0 group-hover:opacity-100"
                              title="Delete task"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {/* Title & Description */}
                        <div>
                          <h4 className="text-xs font-bold text-slate-900 group-hover:text-indigo-900 transition-colors leading-snug">
                            {task.title}
                          </h4>
                          {task.description && (
                            <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                              {task.description}
                            </p>
                          )}
                        </div>

                        {/* Assignee & Due Date Meta */}
                        <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[10px] text-slate-500">
                          <div className="flex items-center gap-1 truncate max-w-[130px]">
                            <div className="w-4 h-4 rounded-full bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center text-[9px] shrink-0">
                              {task.assigneeName.charAt(0)}
                            </div>
                            <span className="truncate font-medium">{task.assigneeName}</span>
                          </div>

                          <div className="flex items-center gap-1 font-medium text-slate-400">
                            <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{task.dueDate}</span>
                          </div>
                        </div>

                        {/* Mobile & Touch Quick-Move Control Bar */}
                        <div className="flex items-center justify-between pt-1.5 border-t border-slate-100/80 bg-slate-50/60 -mx-3 -mb-3 px-2.5 py-1.5 rounded-b-xl text-[10px]">
                          <span className="text-[9px] font-semibold text-slate-400">Move:</span>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={!canMoveLeft}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStepMove(task.id, task.status, -1);
                              }}
                              className={`p-1 rounded bg-white border border-slate-200 text-slate-600 transition-colors ${
                                canMoveLeft
                                  ? 'hover:bg-indigo-50 hover:text-indigo-600 cursor-pointer shadow-2xs'
                                  : 'opacity-30 cursor-not-allowed'
                              }`}
                              title="Move left to previous column"
                            >
                              <ChevronLeft className="w-3 h-3" />
                            </button>

                            <select aria-label="Task status"
                              value={task.status}
                              onChange={(e) => {
                                e.stopPropagation();
                                handleQuickStatusChange(task.id, e.target.value as TaskColumnStatus);
                              }}
                              className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 text-[10px] font-medium focus:ring-1 focus:ring-indigo-400"
                            >
                              <option value="todo">To Do</option>
                              <option value="in_progress">In Progress</option>
                              <option value="review">Review</option>
                              <option value="done">Done</option>
                            </select>

                            <button
                              type="button"
                              disabled={!canMoveRight}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStepMove(task.id, task.status, 1);
                              }}
                              className={`p-1 rounded bg-white border border-slate-200 text-slate-600 transition-colors ${
                                canMoveRight
                                  ? 'hover:bg-indigo-50 hover:text-indigo-600 cursor-pointer shadow-2xs'
                                  : 'opacity-30 cursor-not-allowed'
                              }`}
                              title="Move right to next column"
                            >
                              <ChevronRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal: Create New Club Action Item */}
      {showCreateModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="p-4 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                  <ClipboardList className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">New Club Deliverable</h3>
                  <p className="text-[10px] text-slate-400">Scoped to {clubName}</p>
                </div>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-white p-1 rounded-md transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="p-4 sm:p-5 space-y-3.5">
              <div>
                <label htmlFor="ClubLeaderTasksBoard-newTaskTitle" className="block text-xs font-bold text-slate-700 mb-1">
                  Deliverable Title *
                </label>
                <input id="ClubLeaderTasksBoard-newTaskTitle"
                  type="text"
                  required
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="e.g. Confirm Room 402 AV equipment setup"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                />
              </div>

              <div>
                <label htmlFor="ClubLeaderTasksBoard-newTaskDescription" className="block text-xs font-bold text-slate-700 mb-1">
                  Description / Action Plan
                </label>
                <textarea id="ClubLeaderTasksBoard-newTaskDescription"
                  rows={2}
                  value={newTaskDescription}
                  onChange={(e) => setNewTaskDescription(e.target.value)}
                  placeholder="Detailed instructions or meeting requirements..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ClubLeaderTasksBoard-newTaskAssignee" className="block text-xs font-bold text-slate-700 mb-1">
                    Assignee Officer
                  </label>
                  <input id="ClubLeaderTasksBoard-newTaskAssignee"
                    type="text"
                    value={newTaskAssignee}
                    onChange={(e) => setNewTaskAssignee(e.target.value)}
                    placeholder="e.g. Executive Officer"
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label htmlFor="ClubLeaderTasksBoard-newTaskPriority" className="block text-xs font-bold text-slate-700 mb-1">
                    Priority
                  </label>
                  <select id="ClubLeaderTasksBoard-newTaskPriority"
                    value={newTaskPriority}
                    onChange={(e) => setNewTaskPriority(e.target.value as 'Low' | 'Medium' | 'High')}
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="High">High Priority</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ClubLeaderTasksBoard-newTaskCategory" className="block text-xs font-bold text-slate-700 mb-1">
                    Category
                  </label>
                  <select id="ClubLeaderTasksBoard-newTaskCategory"
                    value={newTaskCategory}
                    onChange={(e) => setNewTaskCategory(e.target.value as ClubLeaderTask['category'])}
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="Event Operations">Event Operations</option>
                    <option value="Communications">Communications</option>
                    <option value="Finance & Governance">Finance & Governance</option>
                    <option value="Outreach">Outreach</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="ClubLeaderTasksBoard-newTaskDueDate" className="block text-xs font-bold text-slate-700 mb-1">
                    Target Due Date
                  </label>
                  <input id="ClubLeaderTasksBoard-newTaskDueDate"
                    type="date"
                    value={newTaskDueDate}
                    onChange={(e) => setNewTaskDueDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ClubLeaderTasksBoard-newTaskColumn" className="block text-xs font-bold text-slate-700 mb-1">
                  Initial Status Lane
                </label>
                <select id="ClubLeaderTasksBoard-newTaskColumn"
                  value={newTaskColumn}
                  onChange={(e) => setNewTaskColumn(e.target.value as TaskColumnStatus)}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="todo">To Do (Backlog)</option>
                  <option value="in_progress">In Progress</option>
                  <option value="review">Under Review</option>
                  <option value="done">Completed</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-xs cursor-pointer"
                >
                  Create Action Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
