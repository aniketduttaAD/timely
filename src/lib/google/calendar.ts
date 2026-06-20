import { google, calendar_v3 } from "googleapis";
import { getGoogleOAuth2Client } from "./client";

/**
 * Instantiates and returns an authenticated Google Calendar client for the given user.
 */
export async function getCalendarClient(userId: string): Promise<calendar_v3.Calendar> {
  const auth = await getGoogleOAuth2Client(userId);
  return google.calendar({ version: "v3", auth });
}

/**
 * Lists primary calendar events within a specific time window.
 */
export async function listEvents(
  userId: string,
  timeMin: Date,
  timeMax: Date
): Promise<calendar_v3.Schema$Event[]> {
  const calendar = await getCalendarClient(userId);
  const response = await calendar.events.list({
    calendarId: "primary",
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: true,
    orderBy: "startTime",
  });
  return response.data.items || [];
}

/**
 * Creates an event on the user's primary calendar.
 */
export async function createEvent(
  userId: string,
  event: calendar_v3.Schema$Event
): Promise<calendar_v3.Schema$Event> {
  const calendar = await getCalendarClient(userId);
  const response = await calendar.events.insert({
    calendarId: "primary",
    requestBody: event,
  });
  return response.data;
}

/**
 * Updates/patches an event on the user's primary calendar.
 */
export async function updateEvent(
  userId: string,
  eventId: string,
  event: calendar_v3.Schema$Event
): Promise<calendar_v3.Schema$Event> {
  const calendar = await getCalendarClient(userId);
  const response = await calendar.events.patch({
    calendarId: "primary",
    eventId,
    requestBody: event,
  });
  return response.data;
}

/**
 * Deletes an event from the user's primary calendar.
 */
export async function deleteEvent(userId: string, eventId: string): Promise<void> {
  const calendar = await getCalendarClient(userId);
  await calendar.events.delete({
    calendarId: "primary",
    eventId,
  });
}
