"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { getTodosAction, toggleTodoAction } from "@/app/actions/todos";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, CheckSquare, Check, ArrowRight } from "lucide-react";
import type { todos } from "@/lib/db/schema";

type TodoRow = typeof todos.$inferSelect;

export function TodayTasksWidget() {
  const queryClient = useQueryClient();

  const { data: todosData, isLoading } = useQuery({
    queryKey: ["today-todos"],
    queryFn: async () => {
      const res = await getTodosAction({ filter: "today" });
      if (res.success) return res.todos.slice(0, 5);
      return [];
    },
  });

  const toggleMutation = useMutation({
    mutationFn: toggleTodoAction,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["today-todos"] });
      queryClient.invalidateQueries({ queryKey: ["todos"] });
    },
  });

  const items = todosData ?? [];

  return (
    <Card className="border-zinc-200/60 dark:border-zinc-800/60 bg-white/50 dark:bg-zinc-900/50 backdrop-blur-md">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-xl font-bold">Today&apos;s Tasks</CardTitle>
          <CardDescription>Due today, overdue, or unscheduled.</CardDescription>
        </div>
        <Badge variant="secondary" className="rounded-lg">
          {items.length} {items.length === 1 ? "Task" : "Tasks"}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-zinc-400" />
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-8 text-zinc-400 dark:text-zinc-500 text-sm">
            <CheckSquare className="h-10 w-10 mx-auto stroke-1 opacity-50 mb-2" />
            No pending tasks for today.
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((todo: TodoRow) => (
              <div
                key={todo.id}
                className="flex items-center gap-3 p-3 rounded-xl border border-zinc-100 dark:border-zinc-800 bg-white/50 dark:bg-zinc-900/30"
              >
                <button
                  type="button"
                  onClick={() => toggleMutation.mutate(todo.id)}
                  disabled={toggleMutation.isPending}
                  className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md border-2 border-zinc-300 dark:border-zinc-600 hover:border-emerald-400 transition-colors cursor-pointer"
                  aria-label="Mark complete"
                >
                  {todo.completed && <Check className="h-3 w-3 text-emerald-500" />}
                </button>
                <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate flex-1">
                  {todo.title}
                </span>
              </div>
            ))}
          </div>
        )}
        <Link
          href="/tasks"
          className="inline-flex items-center gap-1 text-sm font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50 transition-colors"
        >
          View all tasks
          <ArrowRight className="h-4 w-4" />
        </Link>
      </CardContent>
    </Card>
  );
}
