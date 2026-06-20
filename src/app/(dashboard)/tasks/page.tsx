"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { calendar_v3 } from "googleapis";
import {
  getTodosAction,
  createTodoAction,
  updateTodoAction,
  toggleTodoAction,
  deleteTodoAction,
  linkTodoToEventAction,
  type TodoFilter,
  type TodoWithLink,
} from "@/app/actions/todos";
import { getEventsAction } from "@/app/actions/calendar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { TaskEventPicker, type TaskEventOption } from "@/components/task-event-picker";
import { DateTimePicker } from "@/components/datetime-picker";
import { Loader2, CheckSquare, Trash2, Plus, Check } from "lucide-react";

type TodoRow = TodoWithLink;
type CalEvent = calendar_v3.Schema$Event;

const FILTERS: { id: TodoFilter; label: string }[] = [
  { id: "all", label: "Active" },
  { id: "today", label: "Today" },
  { id: "upcoming", label: "Upcoming" },
  { id: "completed", label: "Done" },
];

function calEventToOption(ev: CalEvent): TaskEventOption | null {
  if (!ev.id) return null;
  return {
    id: ev.id,
    title: ev.summary || "Untitled",
    start: ev.start?.dateTime || ev.start?.date || null,
  };
}

export default function TasksPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<TodoFilter>("all");
  const [newTitle, setNewTitle] = useState("");

  const { data: todosData, isLoading } = useQuery({
    queryKey: ["todos", filter],
    queryFn: async () => {
      const res = await getTodosAction({ filter });
      if (res.success) return res.todos;
      throw new Error(res.error);
    },
  });

  const { data: eventsData } = useQuery({
    queryKey: ["events-for-todos-upcoming"],
    queryFn: async () => {
      const start = new Date();
      const end = new Date();
      end.setDate(end.getDate() + 30);
      const res = await getEventsAction(start.toISOString(), end.toISOString());
      if (res.success) return res.events as CalEvent[];
      return [];
    },
  });

  const upcomingEvents: TaskEventOption[] = (eventsData ?? [])
    .map(calEventToOption)
    .filter((e): e is TaskEventOption => e !== null);

  const eventTitleById = (eventId: string | null | undefined) => {
    if (!eventId) return null;
    return upcomingEvents.find((e) => e.id === eventId)?.title ?? "Linked event";
  };

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["todos"] });
    queryClient.invalidateQueries({ queryKey: ["today-todos"] });
    queryClient.invalidateQueries({ queryKey: ["event-todos"] });
  };

  const createMutation = useMutation({
    mutationFn: (title: string) => createTodoAction({ title }),
    onSuccess: (res) => {
      if (res.success) {
        setNewTitle("");
        invalidate();
      }
    },
  });

  const toggleMutation = useMutation({
    mutationFn: toggleTodoAction,
    onSuccess: () => invalidate(),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteTodoAction,
    onSuccess: () => invalidate(),
  });

  const updateDueMutation = useMutation({
    mutationFn: ({ id, dueDate }: { id: string; dueDate: string | null }) =>
      updateTodoAction(id, { dueDate }),
    onSuccess: () => invalidate(),
  });

  const linkMutation = useMutation({
    mutationFn: ({ id, eventId }: { id: string; eventId: string | null }) =>
      linkTodoToEventAction(id, eventId),
    onSuccess: () => invalidate(),
  });

  const todoList = todosData ?? [];

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const t = newTitle.trim();
    if (!t) return;
    createMutation.mutate(t);
  };

  return (
    <div className="space-y-3 sm:space-y-6 max-w-4xl pb-1">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
          <CheckSquare className="h-6 w-6 sm:h-8 sm:w-8" />
          Tasks
        </h1>
        <p className="hidden sm:block text-zinc-500 dark:text-zinc-400 text-sm">
          Add tasks inline, set due dates, or link to calendar events.
        </p>
      </div>

      <div className="flex gap-1.5 sm:gap-2 overflow-x-auto pb-0.5 -mx-1 px-1 scrollbar-none">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg sm:rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer active:scale-[0.98] whitespace-nowrap shrink-0 ${
              filter === f.id
                ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950"
                : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <Card className="border-zinc-200/60 dark:border-zinc-800/60 bg-white/50 dark:bg-zinc-900/50 backdrop-blur-md shadow-sm">
        <CardContent className="p-3 sm:p-6 space-y-2">
          {filter !== "completed" && (
            <form onSubmit={handleAdd} className="flex gap-2 mb-2 sm:mb-4">
              <Input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="What needs to be done?"
                className="flex-1 h-9 sm:h-10 rounded-xl border-zinc-200 dark:border-zinc-800 text-sm"
              />
              <Button
                type="submit"
                disabled={createMutation.isPending || !newTitle.trim()}
                className="h-9 sm:h-10 px-3 sm:px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:hover:bg-zinc-100 dark:text-zinc-950 font-semibold cursor-pointer shrink-0 text-sm"
              >
                {createMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Plus className="h-4 w-4 sm:mr-1" />
                    <span className="hidden sm:inline">Add</span>
                  </>
                )}
              </Button>
            </form>
          )}

          {isLoading ? (
            <div className="flex justify-center py-10 sm:py-16 text-zinc-400">
              <Loader2 className="h-7 w-7 animate-spin" />
            </div>
          ) : todoList.length === 0 ? (
            <div className="text-center py-8 sm:py-12 text-zinc-400 dark:text-zinc-500 text-sm">
              No tasks here yet.
            </div>
          ) : (
            <div className="space-y-2">
              {todoList.map((todo: TodoRow) => {
                const isLinked = !!todo.googleEventId;
                const dueDate = todo.dueDate
                  ? todo.dueDate instanceof Date
                    ? todo.dueDate
                    : new Date(todo.dueDate)
                  : null;

                return (
                  <div
                    key={todo.id}
                    className={`rounded-xl border p-2.5 sm:p-3 transition-all ${
                      todo.completed
                        ? "border-zinc-100 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/20 opacity-70"
                        : "border-zinc-100 dark:border-zinc-800 bg-white/50 dark:bg-zinc-900/30 hover:border-zinc-200 dark:hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleMutation.mutate(todo.id)}
                        disabled={toggleMutation.isPending}
                        className={`mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md border-2 transition-colors cursor-pointer ${
                          todo.completed
                            ? "border-emerald-500 bg-emerald-500 text-white"
                            : "border-zinc-300 dark:border-zinc-600 hover:border-emerald-400"
                        }`}
                        aria-label={todo.completed ? "Mark incomplete" : "Mark complete"}
                      >
                        {todo.completed && <Check className="h-3 w-3" />}
                      </button>

                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-start gap-2">
                          <span
                            className={`flex-1 text-sm font-medium leading-snug ${
                              todo.completed
                                ? "line-through text-zinc-400"
                                : "text-zinc-900 dark:text-zinc-50"
                            }`}
                          >
                            {todo.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => deleteMutation.mutate(todo.id)}
                            disabled={deleteMutation.isPending}
                            className="p-1.5 rounded-lg text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 cursor-pointer shrink-0 -mr-1"
                            aria-label="Delete task"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        {!todo.completed && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <DateTimePicker
                              size="sm"
                              value={dueDate}
                              disabled={isLinked}
                              placeholder="Due date"
                              onChange={(next) =>
                                updateDueMutation.mutate({
                                  id: todo.id,
                                  dueDate: next ? next.toISOString() : null,
                                })
                              }
                            />
                            <TaskEventPicker
                              size="sm"
                              value={todo.googleEventId}
                              linkedTitle={
                                todo.linkedEventTitle ?? eventTitleById(todo.googleEventId)
                              }
                              upcomingEvents={upcomingEvents}
                              onSelect={(eventId) => linkMutation.mutate({ id: todo.id, eventId })}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
