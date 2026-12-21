export type MessageRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: string;
  responseId?: string;
  complaint?: Complaint;
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: string;
}

export type ComplaintPriority = "Low" | "Medium" | "High" | "Urgent";
export type ComplaintStatus = "Pending" | "In Progress" | "Resolved" | "Rejected";

export interface Complaint {
  id: number;
  ticket_id: string;
  student_name: string;
  location: string;
  original_message: string;
  summary: string;
  department: string;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  created_at: string;
  updated_at: string;
}

export interface ChatApiResponse {
  reply: string;
  complaint: Complaint | null;
}

export interface StudentProfile {
  prn: string;
  fullName: string;
  department: string | null;
}

export interface AuthSession {
  token: string;
  student: StudentProfile;
}

export interface TrackingComplaint {
  ticket_id: string;
  summary: string;
  department: string;
  priority: ComplaintPriority;
  location: string;
  status: ComplaintStatus;
  created_at: string;
  updated_at: string;
}

export interface AdminStats {
  total: number;
  pending: number;
  in_progress: number;
  resolved: number;
  departments: Array<{ department: string; count: number }>;
}
