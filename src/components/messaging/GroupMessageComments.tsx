import React, { useEffect, useState } from "react";
import { Loader2, Send, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import {
  addGroupMessageComment,
  deleteGroupComment,
  editGroupComment,
  getGroupMessageComments,
  IGroupCommentRaw,
} from "@/services/groupChat.service";

interface GroupMessageCommentsProps {
  messageId: string;
  currentUserId?: string;
}

const unwrapComments = (payload: unknown): IGroupCommentRaw[] => {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object" && Array.isArray((payload as { comments?: unknown }).comments)) {
    return (payload as { comments: IGroupCommentRaw[] }).comments;
  }
  return [];
};

export const GroupMessageComments: React.FC<GroupMessageCommentsProps> = ({
  messageId,
  currentUserId,
}) => {
  const [comments, setComments] = useState<IGroupCommentRaw[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<IGroupCommentRaw | null>(null);
  const [editing, setEditing] = useState<IGroupCommentRaw | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getGroupMessageComments(messageId)
      .then((payload) => {
        if (!cancelled) setComments(unwrapComments(payload));
      })
      .catch(() => {
        if (!cancelled) toast.error("Could not load comments");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [messageId]);

  const submit = async () => {
    const value = text.trim();
    if (!value || sending) return;
    setSending(true);
    try {
      if (editing) {
        const updated = await editGroupComment(editing.id, value);
        setComments((prev) =>
          prev.map((comment) =>
            comment.id === updated.id
              ? { ...comment, ...updated }
              : {
                  ...comment,
                  replies: comment.replies?.map((reply) =>
                    reply.id === updated.id ? { ...reply, ...updated } : reply,
                  ),
                },
          ),
        );
        setEditing(null);
      } else {
        const created = await addGroupMessageComment(messageId, {
          text: value,
          parentId: replyTo?.id,
        });
        if (replyTo) {
          setComments((prev) =>
            prev.map((comment) =>
              comment.id === replyTo.id
                ? { ...comment, replies: [...(comment.replies || []), created] }
                : comment,
            ),
          );
          setReplyTo(null);
        } else {
          setComments((prev) => [created, ...prev]);
        }
      }
      setText("");
    } catch {
      toast.error("Could not save that comment");
    } finally {
      setSending(false);
    }
  };

  const remove = async (comment: IGroupCommentRaw, parentId?: string) => {
    try {
      await deleteGroupComment(comment.id);
      if (parentId) {
        setComments((prev) =>
          prev.map((item) =>
            item.id === parentId
              ? { ...item, replies: (item.replies || []).filter((reply) => reply.id !== comment.id) }
              : item,
          ),
        );
      } else {
        setComments((prev) => prev.filter((item) => item.id !== comment.id));
      }
    } catch {
      toast.error("Could not delete that comment");
    }
  };

  const renderComment = (comment: IGroupCommentRaw, parentId?: string) => {
    const mine = !!currentUserId && comment.userId === currentUserId;
    return (
      <div key={comment.id} className={parentId ? "ml-4 mt-1" : "mt-2"}>
        <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5">
          <p className="text-[11px] font-semibold text-slate-800">
            {comment.user?.fullNames || "Member"}
          </p>
          <p className="text-xs text-slate-700 whitespace-pre-wrap">{comment.text}</p>
          <div className="mt-1 flex items-center gap-2 text-[10px] font-semibold text-slate-500">
            {!parentId && (
              <button
                type="button"
                className="hover:text-primary"
                onClick={() => {
                  setReplyTo(comment);
                  setEditing(null);
                  setText("");
                }}
              >
                Reply
              </button>
            )}
            {mine && (
              <button
                type="button"
                className="hover:text-primary"
                onClick={() => {
                  setEditing(comment);
                  setReplyTo(null);
                  setText(comment.text);
                }}
              >
                Edit
              </button>
            )}
            {mine && (
              <button
                type="button"
                className="hover:text-rose-600 inline-flex items-center gap-0.5"
                onClick={() => remove(comment, parentId)}
              >
                <Trash2 className="h-3 w-3" />
                Delete
              </button>
            )}
          </div>
        </div>
        {(comment.replies || []).map((reply) => renderComment(reply, comment.id))}
      </div>
    );
  };

  return (
    <div className="mt-1 rounded-xl border border-slate-200 bg-white p-2">
      {loading ? (
        <div className="flex items-center gap-2 px-1 py-2 text-xs text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Loading comments
        </div>
      ) : comments.length === 0 ? (
        <p className="px-1 py-1 text-[11px] text-slate-400">No comments yet</p>
      ) : (
        comments.map((comment) => renderComment(comment))
      )}

      {(replyTo || editing) && (
        <p className="mt-2 px-1 text-[10px] text-slate-500">
          {editing ? "Editing your comment" : `Replying to ${replyTo?.user?.fullNames || "comment"}`}
          <button
            type="button"
            className="ml-2 font-semibold text-primary"
            onClick={() => {
              setReplyTo(null);
              setEditing(null);
              setText("");
            }}
          >
            Cancel
          </button>
        </p>
      )}

      <div className="mt-2 flex items-center gap-1.5">
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void submit();
            }
          }}
          placeholder={replyTo ? "Write a reply" : "Write a comment"}
          className="flex-1 rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-800 outline-none focus:border-primary"
        />
        <button
          type="button"
          onClick={() => void submit()}
          disabled={sending || !text.trim()}
          className="rounded-lg bg-primary p-1.5 text-white disabled:opacity-40"
          title="Send comment"
        >
          {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );
};
