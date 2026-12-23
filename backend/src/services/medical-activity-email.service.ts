import nodemailer from "nodemailer";
import { z } from "zod";
import { env } from "../config/env";
import { AppError } from "../utils/AppError";

type MedicalActivityEmailInput = {
  recipient: string;
  reference: string | null;
  activityTitle: string;
  activityDate: string;
  activityUrl: string;
  event: "submitted" | "approved" | "declined" | "cancelled" | "activity_updated";
};

const emailMessages: Record<MedicalActivityEmailInput["event"], string> = {
  submitted: "Your registration was received and is awaiting verification. A submission does not guarantee a confirmed slot.",
  approved: "Your registration has been approved. Please present your reference number during the scheduled activity.",
  declined: "Your registration could not be approved. Please check the status page or contact the hospital for assistance.",
  cancelled: "Your registration has been cancelled. Please contact the hospital if you need assistance.",
  activity_updated: "Important details for this medical activity have changed. Please check the activity page or contact the hospital for current information.",
};

function isAcceptedRecipient(recipient: string | { address: string }, expected: string): boolean {
  const address = typeof recipient === "string" ? recipient : recipient.address;
  return address.toLowerCase() === expected.toLowerCase();
}

export async function sendMedicalActivityEmail(input: MedicalActivityEmailInput): Promise<void> {
  const sender = env.contactGmailSmtpUser.trim();
  const recipient = input.recipient.trim();
  const password = env.contactGmailSmtpAppPassword.replace(/\s/g, "");
  if (!password || !z.string().email().safeParse(sender).success || !z.string().email().safeParse(recipient).success) {
    throw new AppError(503, "Email notification is not available.", "MEDICAL_ACTIVITY_EMAIL_NOT_CONFIGURED");
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: sender, pass: password },
  });
  let accepted: Array<string | { address: string }>;
  try {
    const result = await transporter.sendMail({
      from: sender,
      to: recipient,
      subject: `Casiguran District Hospital - ${input.activityTitle}`,
      text: [
        "Casiguran District Hospital medical activity update",
        "",
        `Activity: ${input.activityTitle}`,
        `Date: ${input.activityDate}`,
        `Activity details: ${input.activityUrl}`,
        `Status: ${emailMessages[input.event]}`,
        ...(input.reference ? [`Registration reference: ${input.reference}`] : []),
        "",
        "Keep this reference private. Your hospital registration records do not change unless the hospital updates the status.",
        "This email was sent because you opted in to registration email notifications.",
      ].join("\n"),
    });
    accepted = result.accepted;
  } catch (error) {
    const errorCode = error && typeof error === "object" && "code" in error && typeof error.code === "string"
      ? error.code
      : error instanceof Error ? error.name : "UNKNOWN";
    console.error("[medical activity email submission failed]", errorCode);
    throw new AppError(502, "Email notification could not be submitted.", "MEDICAL_ACTIVITY_EMAIL_FAILED");
  }

  if (!accepted.some((item) => isAcceptedRecipient(item, recipient))) {
    throw new AppError(502, "Email notification was not accepted by the configured mail service.", "MEDICAL_ACTIVITY_EMAIL_REJECTED");
  }
}
