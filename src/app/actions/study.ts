"use server";

import { requireUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { studySubjects } from "@/lib/db/schema";
import { createEvent } from "@/lib/google/calendar";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const SlotSchema = z
  .array(
    z.object({
      day: z.enum(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]),
      start: z.string().regex(/^\d{2}:\d{2}$/, "start must be HH:MM"),
      end: z.string().regex(/^\d{2}:\d{2}$/, "end must be HH:MM"),
    })
  )
  .max(28);

export async function getStudySubjectsAction() {
  try {
    const user = await requireUser();
    const subjects = await db
      .select()
      .from(studySubjects)
      .where(eq(studySubjects.userId, user.id!));
    return { success: true, subjects };
  } catch (error: unknown) {
    console.error("Server Action getStudySubjectsAction failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch study subjects",
    };
  }
}

export async function createStudySubjectAction(name: string, color: string, scheduleJson?: string) {
  try {
    const user = await requireUser();
    const [subject] = await db
      .insert(studySubjects)
      .values({
        userId: user.id!,
        name,
        color,
        schedule: scheduleJson || "[]",
        active: true,
      })
      .returning();

    revalidatePath("/dashboard");
    revalidatePath("/study");
    return { success: true, subject };
  } catch (error: unknown) {
    console.error("Server Action createStudySubjectAction failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to create study subject",
    };
  }
}

export async function deleteStudySubjectAction(id: string) {
  try {
    const user = await requireUser();
    await db
      .delete(studySubjects)
      .where(and(eq(studySubjects.id, id), eq(studySubjects.userId, user.id!)));

    revalidatePath("/dashboard");
    revalidatePath("/study");
    return { success: true };
  } catch (error: unknown) {
    console.error("Server Action deleteStudySubjectAction failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to delete study subject",
    };
  }
}

export async function autoScheduleStudySessionsAction(subjectId: string) {
  try {
    const user = await requireUser();

    // 1. Fetch study subject details
    const results = await db
      .select()
      .from(studySubjects)
      .where(and(eq(studySubjects.id, subjectId), eq(studySubjects.userId, user.id!)))
      .limit(1);

    const subject = results[0];
    if (!subject) {
      throw new Error("Study subject not found");
    }

    // Parse and validate slots.
    // Expected format: Array of { day: string; start: string; end: string; }
    // e.g. [{"day": "Monday", "start": "09:00", "end": "11:00"}]
    let rawSlots: unknown;
    try {
      rawSlots = JSON.parse(subject.schedule || "[]");
    } catch {
      throw new Error("Study subject has invalid schedule data.");
    }
    const slots = SlotSchema.parse(rawSlots);
    if (slots.length === 0) {
      throw new Error(
        "No study slots configured for this subject. Update the subject schedule first."
      );
    }

    const daysOfWeek = [
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ];
    const now = new Date();
    const promises = [];

    // 2. Iterate over the next 7 days and match slots
    for (let i = 0; i < 7; i++) {
      const targetDate = new Date();
      targetDate.setDate(now.getDate() + i);
      const dayName = daysOfWeek[targetDate.getDay()];

      const matchingSlots = slots.filter(
        (slot) => slot.day?.toLowerCase() === dayName.toLowerCase()
      );

      for (const slot of matchingSlots) {
        const [startHour, startMin] = slot.start.split(":").map(Number);
        const [endHour, endMin] = slot.end.split(":").map(Number);

        const startDateTime = new Date(targetDate);
        startDateTime.setHours(startHour, startMin, 0, 0);

        const endDateTime = new Date(targetDate);
        endDateTime.setHours(endHour, endMin, 0, 0);

        // Skip slot if it is in the past
        if (startDateTime < now) continue;

        promises.push(
          createEvent(user.id!, {
            summary: `📚 Study: ${subject.name}`,
            description: `Auto-scheduled study session for ${subject.name}. Configured slot: ${dayName} ${slot.start}-${slot.end}`,
            start: {
              dateTime: startDateTime.toISOString(),
            },
            end: {
              dateTime: endDateTime.toISOString(),
            },
          })
        );
      }
    }

    await Promise.all(promises);

    revalidatePath("/dashboard");
    revalidatePath("/calendar");
    return { success: true, count: promises.length };
  } catch (error: unknown) {
    console.error("Server Action autoScheduleStudySessionsAction failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to auto-schedule study sessions",
    };
  }
}
