"use server";

import { requireUser } from "@/lib/auth/session";
import { listEvents, createEvent, updateEvent, deleteEvent } from "@/lib/google/calendar";
import { revalidatePath } from "next/cache";

export async function getEventsAction(startISO: string, endISO: string) {
  try {
    const user = await requireUser();
    const start = new Date(startISO);
    const end = new Date(endISO);
    const events = await listEvents(user.id!, start, end);
    return { success: true, events };
  } catch (error: unknown) {
    console.error("Server Action getEventsAction failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch calendar events",
    };
  }
}

export async function createEventAction(eventData: Record<string, unknown>) {
  try {
    const user = await requireUser();
    const event = await createEvent(user.id!, eventData);
    revalidatePath("/dashboard");
    revalidatePath("/calendar");
    return { success: true, event };
  } catch (error: unknown) {
    console.error("Server Action createEventAction failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to create calendar event",
    };
  }
}

export async function updateEventAction(eventId: string, eventData: Record<string, unknown>) {
  try {
    const user = await requireUser();
    const event = await updateEvent(user.id!, eventId, eventData);
    revalidatePath("/dashboard");
    revalidatePath("/calendar");
    return { success: true, event };
  } catch (error: unknown) {
    console.error("Server Action updateEventAction failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to update calendar event",
    };
  }
}

export async function deleteEventAction(eventId: string) {
  try {
    const user = await requireUser();
    await deleteEvent(user.id!, eventId);
    revalidatePath("/dashboard");
    revalidatePath("/calendar");
    return { success: true };
  } catch (error: unknown) {
    console.error("Server Action deleteEventAction failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to delete calendar event",
    };
  }
}
