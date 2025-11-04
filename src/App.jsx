import React, { useEffect, useMemo, useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Plus, Trash2, CalendarClock, RefreshCcw, Inbox, CheckCircle2, MoreHorizontal, Download, Upload, Search, Filter, ArrowUpDown, Bell, Mail, BookMarked, ClipboardList, Clock, AlertTriangle } from "lucide-react"

const LISTS = [
  { id: "inbox", name: "📥 Inbox" },
  { id: "next", name: "Next Actions" },
  { id: "projects", name: "Projects" },
  { id: "waiting", name: "Waiting For" },
  { id: "someday", name: "Someday/Maybe" },
  { id: "master", name: "Master Task List" },
  { id: "review", name: "Daily Review" },
]

const PRIORITIES = [
  { id: "none", label: "None" },
  { id: "low", label: "Low" },
  { id: "med", label: "Medium" },
  { id: "high", label: "High" },
]

const RECURRENCE = [
  { id: "none", label: "Does not repeat" },
  { id: "daily", label: "Daily" },
  { id: "weekly", label: "Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "yearly", label: "Yearly" },
  { id: "custom-2w", label: "Every 2 weeks" },
  { id: "custom-3m", label: "Every 3 months" },
]

const STORAGE_KEY = "gtd-dashboard-v2"

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}
function startOfDay(d) {
  const x = new Date(d)
  x.setHours(0,0,0,0)
  return x
}
function addRecurrence(dateStr, pattern) {
  if (!dateStr) return ""
  const d = new Date(dateStr)
  switch (pattern) {
    case "daily": d.setDate(d.getDate() + 1); break
    case "weekly": d.setDate(d.getDate() + 7); break
    case "monthly": d.setMonth(d.getMonth() + 1); break
    case "yearly": d.setFullYear(d.getFullYear() + 1); break
    case "custom-2w": d.setDate(d.getDate() + 14); break
    case "custom-3m": d.setMonth(d.getMonth() + 3); break
    default: return ""
  }
  return d.toISOString().slice(0,10)
}

const byDueThenPriority = (a,b)=>{
  const ad = a.due_date || "9999-12-31"
  const bd = b.due_date || "9999-12-31"
  if (ad < bd) return -1
  if (ad > bd) return 1
  const score = p => p==="high"?0:p==="med"?1:p==="low"?2:3
  return score(a.priority)-score(b.priority)
}

export default function App(){
  const [tasks, setTasks] = useState([])
  const [activeList, setActiveList] = useState("inbox")
  const [query, setQuery] = useState("")
  const [showCompleted, setShowCompleted] = useState(false)
  const [newTask, setNewTask] = useState({ title: "", notes: "", due_date: "", list: "inbox", priority: "none", recurrence: "none" })
  const [importing, setImporting] = useState(false)

  useEffect(()=>{
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) { try { setTasks(JSON.parse(saved)) } catch {} }
  },[])
  useEffect(()=>{
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks))
  },[tasks])

  const filtered = useMemo(()=>{
    let base = tasks.filter(t => (activeList === "review" ? true : t.list === activeList))
    if (!showCompleted) base = base.filter(t => !t.completed)
    if (query.trim()) {
      const q = query.toLowerCase()
      base = base.filter(t => (t.title+" "+(t.notes||"")).toLowerCase().includes(q))
    }
    if (activeList === "review"){
      const today = new Date().toISOString().slice(0,10)
      base = tasks.filter(t => !t.completed && t.due_date && t.due_date <= today)
    }
    return [...base].sort(byDueThenPriority)
  }, [tasks, activeList, showCompleted, query])

  const counts = useMemo(()=>{
    const map = Object.fromEntries(LISTS.map(l=>[l.id,0]))
    for (const t of tasks) if (!t.completed && map[t.list]!==undefined) map[t.list]++
    return map
  },[tasks])

  const addTask = ()=>{
    if (!newTask.title.trim()) return
    const t = { id: uid(), created_at: new Date().toISOString(), completed: false, ...newTask }
    setTasks(prev => [t, ...prev])
    setNewTask({ title: "", notes: "", due_date: "", list: activeList==="review"?"inbox":activeList, priority: "none", recurrence: "none" })
  }
  const toggleComplete = (id)=>{
    setTasks(prev=>{
      const curr = prev.find(t=>t.id===id)
      if (!curr) return prev
      const next = prev.map(t=>t.id===id ? { ...t, completed: !t.completed, completed_at: !t.completed? new Date().toISOString() : undefined } : t)
      if (!curr.completed && curr.recurrence && curr.recurrence!=="none"){
        const nextDue = addRecurrence(curr.due_date, curr.recurrence)
        if (nextDue){
          const spawned = { ...curr, id: uid(), completed:false, completed_at: undefined, created_at: new Date().toISOString(), due_date: nextDue }
          return [spawned, ...next]
        }
      }
      return next
    })
  }
  const removeTask = (id)=> setTasks(prev=>prev.filter(t=>t.id!==id))
  const moveTask = (id,list)=> setTasks(prev=>prev.map(t=>t.id===id?{...t, list}:t))
  const updateTask = (id, patch)=> setTasks(prev=>prev.map(t=>t.id===id?{...t, ...patch}:t))

  const exportJSON = ()=>{
    const blob = new Blob([JSON.stringify(tasks,null,2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url; a.download = `gtd-tasks-${new Date().toISOString().slice(0,10)}.json`
    document.body.appendChild(a); a.click(); a.remove()
    URL.revokeObjectURL(url)
  }
  const importJSON = (file)=>{
    const reader = new FileReader()
    reader.onload = () => {
      try{
        const data = JSON.parse(reader.result)
        if (Array.isArray(data)) setTasks(data)
      }catch{}
      setImporting(false)
    }
    reader.readAsText(file)
  }

  const DueBadge = ({due})=>{
    if (!due) return <span className="inline-flex items-center gap-1 text-xs px-2 py-1 border rounded-full"><Clock size={14}/>No date</span>
    const today = startOfDay(new Date())
    const d = startOfDay(due)
    const delta = (d - today)/(1000*60*60*24)
    if (delta < 0) return <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-red-600 text-white"><AlertTriangle size={14}/>Overdue {due.toISOString().slice(0,10)}</span>
    if (delta === 0) return <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-amber-500 text-black"><CalendarClock size={14}/>Today</span>
    if (delta === 1) return <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-amber-200 text-black"><CalendarClock size={14}/>Tomorrow</span>
    return <span className="inline-flex items-center gap-1 text-xs px-2 py-1 border rounded-full"><CalendarClock size={14}/>{due.toISOString().slice(0,10)}</span>
  }
  const PriorityBadge = ({p})=>{
    const common = "inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full"
    if (p==="high") return <span className={common+" bg-rose-600 text-white"}>High</span>
    if (p==="med") return <span className={common+" bg-amber-600 text-white"}>Medium</span>
    if (p==="low") return <span className={common+" bg-emerald-600 text-white"}>Low</span>
    return <span className={common+" border"}>None</span>
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100">
      <div className="max-w-7xl mx-auto p-4 md:p-8 grid grid-cols-12 gap-6">
        {/* Sidebar */}
        <aside className="col-span-12 md:col-span-3">
          <div className="sticky top-6 rounded-2xl shadow-sm border bg-white">
            <div className="p-4 border-b">
              <div className="text-xl font-semibold flex items-center gap-2"><ClipboardList size={20}/> GTD Lists</div>
            </div>
            <div className="p-3 space-y-2">
              {LISTS.map(l => (
                <button key={l.id} onClick={()=>setActiveList(l.id)} className={`w-full text-left px-3 py-2 rounded-xl transition ${activeList===l.id?"bg-black text-white":"hover:bg-slate-100"}`}>
                  <div className="flex items-center justify-between">
                    <span>{l.name}</span>
                    {l.id!=="review" && <span className={`text-xs px-2 py-1 rounded-full border ${activeList===l.id?"bg-white text-black":"bg-slate-50"}`}>{counts[l.id]||0}</span>}
                  </div>
                </button>
              ))}
              <div className="pt-3 flex gap-2">
                <button className="w-full text-sm px-3 py-2 rounded-xl border" onClick={exportJSON}><span className="inline-flex items-center gap-2"><Download size={16}/>Export</span></button>
                <button className="w-full text-sm px-3 py-2 rounded-xl border" onClick={()=>setImporting(true)}><span className="inline-flex items-center gap-2"><Upload size={16}/>Import</span></button>
                {importing && (
                  <input className="w-full text-sm" type="file" accept="application/json" onChange={(e)=>e.target.files?.[0] && importJSON(e.target.files[0])}/>
                )}
              </div>
            </div>
          </div>
        </aside>

        {/* Main */}
        <main className="col-span-12 md:col-span-9 space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <input className="w-full rounded-2xl border pl-10 pr-3 py-2" placeholder="Search tasks…" value={query} onChange={e=>setQuery(e.target.value)}/>
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"/>
            </div>
            <div className="flex items-center gap-2">
              <button className="rounded-2xl border px-3 py-2 text-sm" onClick={()=>setShowCompleted(v=>!v)}>
                <span className="inline-flex items-center gap-2"><Filter size={16}/> {showCompleted? "Hide completed":"Show completed"}</span>
              </button>
              <button className="rounded-2xl border px-3 py-2 text-sm" onClick={()=>setActiveList("review")}>
                <span className="inline-flex items-center gap-2"><Bell size={16}/> Due & Overdue</span>
              </button>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard title="Overdue" value={tasks.filter(t=>!t.completed && t.due_date && new Date(t.due_date) < startOfDay(new Date())).length} icon={<AlertTriangle size={20}/>}/>
            <StatCard title="Due Today" value={tasks.filter(t=>!t.completed && t.due_date === new Date().toISOString().slice(0,10)).length} icon={<CalendarClock size={20}/>}/>
            <StatCard title="Next Actions" value={tasks.filter(t=>!t.completed && t.list==='next').length} icon={<CheckCircle2 size={20}/>}/>
            <StatCard title="Inbox" value={tasks.filter(t=>!t.completed && t.list==='inbox').length} icon={<Inbox size={20}/>}/>
          </div>

          {/* Add New Task */}
          <div className="rounded-2xl border bg-white">
            <div className="p-4 grid grid-cols-12 gap-3 items-start">
              <div className="col-span-12 lg:col-span-4">
                <input className="w-full rounded-xl border px-3 py-2" placeholder="Add new task…" value={newTask.title} onChange={e=>setNewTask(s=>({...s, title: e.target.value}))}/>
              </div>
              <div className="col-span-12 lg:col-span-3">
                <input className="w-full rounded-xl border px-3 py-2" type="date" value={newTask.due_date} onChange={e=>setNewTask(s=>({...s, due_date: e.target.value}))}/>
              </div>
              <div className="col-span-6 lg:col-span-2">
                <select className="w-full rounded-xl border px-3 py-2" value={newTask.priority} onChange={e=>setNewTask(s=>({...s, priority: e.target.value}))}>
                  {PRIORITIES.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
                </select>
              </div>
              <div className="col-span-6 lg:col-span-2">
                <select className="w-full rounded-xl border px-3 py-2" value={newTask.recurrence} onChange={e=>setNewTask(s=>({...s, recurrence: e.target.value}))}>
                  {RECURRENCE.map(r=><option key={r.id} value={r.id}>{r.label}</option>)}
                </select>
              </div>
              <div className="col-span-12 lg:col-span-1 flex justify-end">
                <button onClick={addTask} className="w-full lg:w-auto rounded-xl px-4 py-2 bg-black text-white inline-flex items-center gap-2"><Plus size={16}/>Add</button>
              </div>
              <div className="col-span-12">
                <textarea className="w-full rounded-xl border px-3 py-2" rows={3} placeholder="Notes (optional)" value={newTask.notes} onChange={e=>setNewTask(s=>({...s, notes: e.target.value}))}/>
              </div>
            </div>
          </div>

          {/* Task List */}
          <div className="rounded-2xl border bg-white">
            <div className="p-4 border-b flex items-center justify-between">
              <div className="text-lg font-semibold flex items-center gap-2">
                {activeList === "inbox" && <Inbox size={20}/>}
                {activeList === "next" && <CheckCircle2 size={20}/>}
                {activeList === "projects" && <BookMarked size={20}/>}
                {activeList === "waiting" && <Mail size={20}/>}
                {activeList === "someday" && <Clock size={20}/>}
                {activeList === "master" && <ClipboardList size={20}/>}
                {activeList === "review" && <Bell size={20}/>}
                {LISTS.find(l=>l.id===activeList)?.name}
              </div>
              <span className="inline-flex items-center gap-2 text-xs px-2 py-1 border rounded-full"><ArrowUpDown size={14}/>Sorted by Due → Priority</span>
            </div>
            <div className="grid grid-cols-12 px-4 py-2 text-xs uppercase text-slate-500">
              <div className="col-span-6">Task</div>
              <div className="col-span-2">Due</div>
              <div className="col-span-2">Priority</div>
              <div className="col-span-2 text-right">Actions</div>
            </div>
            <div className="divide-y">
              <AnimatePresence initial={false}>
                {filtered.map(t => (
                  <motion.div key={t.id} layout initial={{opacity:0, y:6}} animate={{opacity:1, y:0}} exit={{opacity:0, y:-6}} className="px-4 py-3 grid grid-cols-12 items-start">
                    <div className="col-span-6 flex items-start gap-3">
                      <input type="checkbox" checked={t.completed} onChange={()=>toggleComplete(t.id)} className="mt-1 h-4 w-4"/>
                      <div>
                        <div className={`font-medium ${t.completed?"line-through text-slate-400":""}`}>{t.title}</div>
                        {t.notes && <div className="text-sm text-slate-500 whitespace-pre-wrap">{t.notes}</div>}
                        <div className="mt-1 flex flex-wrap gap-2">
                          <span className="text-xs px-2 py-1 rounded-full border">{LISTS.find(l=>l.id===t.list)?.name}</span>
                          {t.recurrence!=="none" && <span className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-indigo-600 text-white"><RefreshCcw size={14}/>Repeats</span>}
                        </div>
                      </div>
                    </div>
                    <div className="col-span-2 flex items-center"><DueBadge due={t.due_date? new Date(t.due_date): null}/></div>
                    <div className="col-span-2 flex items-center"><PriorityBadge p={t.priority}/></div>
                    <div className="col-span-2 flex items-center justify-end gap-2">
                      <select className="h-8 w-[140px] rounded-xl border px-2" value={t.list} onChange={(e)=>moveTask(t.id, e.target.value)}>
                        {LISTS.filter(l=>l.id!=='review').map(l=><option key={l.id} value={l.id}>{l.name}</option>)}
                      </select>
                      <div className="relative inline-block">
                        <details>
                          <summary className="list-none cursor-pointer h-8 w-8 grid place-items-center rounded-lg hover:bg-slate-100">
                            <MoreHorizontal size={16}/>
                          </summary>
                          <div className="absolute right-0 mt-2 w-48 rounded-lg border bg-white shadow">
                            <button className="w-full text-left px-3 py-2 hover:bg-slate-50" onClick={()=>updateTask(t.id, { completed: !t.completed, completed_at: !t.completed? new Date().toISOString(): undefined})}>{t.completed? "Mark as active":"Mark as done"}</button>
                            <hr/>
                            <button className="w-full text-left px-3 py-2 hover:bg-slate-50" onClick={()=>{
                              const title = prompt("Edit task title", t.title) ?? t.title
                              const due = prompt("Edit due date (YYYY-MM-DD)", t.due_date || "") ?? t.due_date
                              const notes = prompt("Edit notes", t.notes || "") ?? t.notes
                              updateTask(t.id, { title, due_date: due, notes })
                            }}>Quick edit…</button>
                            <hr/>
                            <button className="w-full text-left px-3 py-2 hover:bg-slate-50 text-red-600" onClick={()=>removeTask(t.id)}><span className="inline-flex items-center gap-2"><Trash2 size={16}/>Delete</span></button>
                          </div>
                        </details>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
              {filtered.length===0 && (
                <div className="px-4 py-10 text-center text-slate-500">No tasks yet — add one above.</div>
              )}
            </div>
          </div>

          {/* Tips */}
          <div className="rounded-2xl border bg-slate-50">
            <div className="p-4 text-sm text-slate-600 space-y-2">
              <div><strong>Tips:</strong> Sort order is Due date → Priority. Use the bell view for a quick Daily Review (overdue + due today).</div>
              <div>Recurring tasks: set a due date and a repeat. When you mark it done, the next occurrence is created automatically.</div>
              <div>Use Export/Import in the sidebar to back up or move tasks between sessions.</div>
            </div>
          </div>

        </main>
      </div>
    </div>
  )
}

function StatCard({ title, value, icon }){
  return (
    <div className="rounded-2xl shadow-sm border bg-white">
      <div className="p-4">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-slate-100">{icon}</div>
          <div>
            <div className="text-sm text-slate-500">{title}</div>
            <div className="text-2xl font-semibold">{value}</div>
          </div>
        </div>
      </div>
    </div>
  )
}
