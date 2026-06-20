"use server";

import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { todos } from "@/lib/db/schema";
import { getCalendarClient } from "@/lib/google/calendar";
import { and, eq, gte, lte, lt, isNull, or, desc } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export type TodoFilter = "all" | "today" | "upcoming" | "completed";

export type TodoWithLink = typeof todos.$inferSelect;

function revalidateTodoPaths() {
  revalidatePath("/tasks");
  revalidatePath("/dashboard");
  revalidatePath("/calendar");
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function endOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

async function getGoogleEventMeta(
  userId: string,
  eventId: string
): Promise<{ title: string; start: Date | null } | null> {
  try {
    const calendar = await getCalendarClient(userId);
    const res = await calendar.events.get({ calendarId: "primary", eventId });
    const startStr = res.data.start?.dateTime || res.data.start?.date;
    return {
      title: res.data.summary || "Untitled",
      start: startStr ? new Date(startStr) : null,
    };
  } catch {
    return null;
  }
}

export async function getTodosAction(options?: { filter?: TodoFilter; eventId?: string }) {
  try {
    const user = await requireUser();
    const filter = options?.filter ?? "all";
    const now = new Date();
    const todayStart = startOfDay(now);
    const todayEnd = endOfDay(now);

    const conditions = [eq(todos.userId, user.id!)];

    if (options?.eventId) {
      conditions.push(eq(todos.googleEventId, options.eventId));
    }

    if (filter === "completed") {
      conditions.push(eq(todos.completed, true));
    } else {
      conditions.push(eq(todos.completed, false));

      if (filter === "today") {
        conditions.push(
          or(
            and(gte(todos.dueDate, todayStart), lte(todos.dueDate, todayEnd)),
            lt(todos.dueDate, todayStart),
            isNull(todos.dueDate)
          )!
        );
      } else if (filter === "upcoming") {
        conditions.push(gte(todos.dueDate, todayStart));
      }
    }

    const rows = await db
      .select()
      .from(todos)
      .where(and(...conditions))
      .orderBy(desc(todos.createdAt));

    return { success: true as const, todos: rows };
  } catch (error: unknown) {
    console.error("Server Action getTodosAction failed:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Failed to fetch todos",
    };
  }
}

export async function createTodoAction(data: {
  title: string;
  description?: string;
  dueDate?: string | null;
  googleEventId?: string | null;
}) {
  try {
    const user = await requireUser();
    const title = data.title.trim();
    if (!title) {
      return { success: false as const, error: "Title is required." };
    }

    let dueDate: Date | null = data.dueDate ? new Date(data.dueDate) : null;
    let linkedEventTitle: string | null = null;

    if (data.googleEventId) {
      const meta = await getGoogleEventMeta(user.id!, data.googleEventId);
      if (!meta) {
        return { success: false as const, error: "Calendar event not found." };
      }
      dueDate = meta.start;
      linkedEventTitle = meta.title;
    }

    const [todo] = await db
      .insert(todos)
      .values({
        userId: user.id!,
        title,
        description: data.description?.trim() || null,
        dueDate,
        googleEventId: data.googleEventId || null,
        linkedEventTitle,
        updatedAt: new Date(),
      })
      .returning();

    revalidateTodoPaths();
    return { success: true as const, todo };
  } catch (error: unknown) {
    console.error("Server Action createTodoAction failed:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Failed to create todo",
    };
  }
}

export async function updateTodoAction(
  id: string,
  data: {
    title?: string;
    description?: string | null;
    dueDate?: string | null;
    googleEventId?: string | null;
  }
) {
  try {
    const user = await requireUser();

    const [existing] = await db
      .select()
      .from(todos)
      .where(and(eq(todos.id, id), eq(todos.userId, user.id!)))
      .limit(1);

    if (!existing) {
      return { success: false as const, error: "Todo not found." };
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (data.title !== undefined) {
      const title = data.title.trim();
      if (!title) return { success: false as const, error: "Title is required." };
      updates.title = title;
    }
    if (data.description !== undefined) updates.description = data.description?.trim() || null;
    if (data.dueDate !== undefined && !existing.googleEventId) {
      updates.dueDate = data.dueDate ? new Date(data.dueDate) : null;
    }
    if (data.googleEventId !== undefined) {
      if (data.googleEventId) {
        const meta = await getGoogleEventMeta(user.id!, data.googleEventId);
        if (!meta) {
          return { success: false as const, error: "Calendar event not found." };
        }
        updates.googleEventId = data.googleEventId;
        updates.dueDate = meta.start;
        updates.linkedEventTitle = meta.title;
      } else {
        updates.googleEventId = null;
        updates.linkedEventTitle = null;
      }
    }

    const [todo] = await db
      .update(todos)
      .set(updates)
      .where(and(eq(todos.id, id), eq(todos.userId, user.id!)))
      .returning();

    if (!todo) {
      return { success: false as const, error: "Todo not found." };
    }

    revalidateTodoPaths();
    return { success: true as const, todo };
  } catch (error: unknown) {
    console.error("Server Action updateTodoAction failed:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Failed to update todo",
    };
  }
}

export async function toggleTodoAction(id: string) {
  try {
    const user = await requireUser();

    const [existing] = await db
      .select()
      .from(todos)
      .where(and(eq(todos.id, id), eq(todos.userId, user.id!)))
      .limit(1);

    if (!existing) {
      return { success: false as const, error: "Todo not found." };
    }

    const completed = !existing.completed;
    const [todo] = await db
      .update(todos)
      .set({
        completed,
        completedAt: completed ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(and(eq(todos.id, id), eq(todos.userId, user.id!)))
      .returning();

    revalidateTodoPaths();
    return { success: true as const, todo };
  } catch (error: unknown) {
    console.error("Server Action toggleTodoAction failed:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Failed to toggle todo",
    };
  }
}

export async function deleteTodoAction(id: string) {
  try {
    const user = await requireUser();
    await db.delete(todos).where(and(eq(todos.id, id), eq(todos.userId, user.id!)));
    revalidateTodoPaths();
    return { success: true as const };
  } catch (error: unknown) {
    console.error("Server Action deleteTodoAction failed:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Failed to delete todo",
    };
  }
}

export async function linkTodoToEventAction(todoId: string, googleEventId: string | null) {
  try {
    const user = await requireUser();

    const updates: {
      googleEventId: string | null;
      linkedEventTitle: string | null;
      updatedAt: Date;
      dueDate?: Date | null;
    } = {
      googleEventId,
      linkedEventTitle: null,
      updatedAt: new Date(),
    };

    if (googleEventId) {
      const meta = await getGoogleEventMeta(user.id!, googleEventId);
      if (!meta) {
        return { success: false as const, error: "Calendar event not found." };
      }
      updates.dueDate = meta.start;
      updates.linkedEventTitle = meta.title;
    }

    const [todo] = await db
      .update(todos)
      .set(updates)
      .where(and(eq(todos.id, todoId), eq(todos.userId, user.id!)))
      .returning();

    if (!todo) {
      return { success: false as const, error: "Todo not found." };
    }

    revalidateTodoPaths();
    return { success: true as const, todo };
  } catch (error: unknown) {
    console.error("Server Action linkTodoToEventAction failed:", error);
    return {
      success: false as const,
      error: error instanceof Error ? error.message : "Failed to link todo",
    };
  }
}
