import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button, Form } from "react-bootstrap";
import { FiMessageCircle, FiPlus, FiSend, FiUsers } from "react-icons/fi";
import { api, API_BASE_URL } from "../../api";
import { EmptyState, ErrorState, LoadingState, PageHeader, SectionCard } from "../ui";
import { useAuth } from "../../context/AuthContext";

const formatTime = (value) => (value ? new Date(value).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" }) : "");

const ChatPage = () => {
  const { user } = useAuth();
  const [channels, setChannels] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [showGroup, setShowGroup] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupMembers, setGroupMembers] = useState([]);
  const [groupError, setGroupError] = useState("");
  const listRef = useRef(null);
  const canCreateGroup = ["admin", "hr", "manager"].includes(String(user?.role || "").toLowerCase());

  const loadChannels = useCallback(async () => {
    const { data, error: err } = await api.getChatChannels();
    setChannels(data);
    setError(err);
    setLoading(false);
  }, []);

  const loadMessages = useCallback(async (channelId) => {
    if (!channelId) return;
    const { data } = await api.getChatMessages(channelId, 0);
    setMessages(data);
    api.markChatRead(channelId);
    loadChannels();
  }, [loadChannels]);

  useEffect(() => {
    loadChannels();
    api.getChatContacts().then((result) => setContacts(result.data));
  }, [loadChannels]);

  useEffect(() => {
    if (!activeId && channels.length > 0) setActiveId(channels[0].id);
  }, [channels, activeId]);

  useEffect(() => {
    loadMessages(activeId);
  }, [activeId, loadMessages]);

  // Real-time: refresh the open conversation and the list when a chat event arrives.
  useEffect(() => {
    const source = new EventSource(`${API_BASE_URL}/backend/api/notifications/stream`, { withCredentials: true });
    const onChat = () => {
      loadChannels();
      loadMessages(activeId);
    };
    source.addEventListener("chat", onChat);
    return () => {
      source.removeEventListener("chat", onChat);
      source.close();
    };
  }, [activeId, loadChannels, loadMessages]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  const send = async (event) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !activeId) return;
    setSending(true);
    setSendError("");
    const result = await api.sendChatMessage(activeId, body);
    setSending(false);
    if (!result.success) {
      setSendError(result.error);
      return;
    }
    setDraft("");
    loadMessages(activeId);
  };

  const startDirect = async (userId) => {
    if (!userId) return;
    const result = await api.openDirectChat(Number(userId));
    if (!result.success) {
      setSendError(result.error);
      return;
    }
    await loadChannels();
    setActiveId(result.channelId);
  };

  const createGroup = async (event) => {
    event.preventDefault();
    setGroupError("");
    if (!groupName.trim() || groupMembers.length === 0) {
      setGroupError("Give the group a name and choose at least one member");
      return;
    }
    const result = await api.createGroupChat({ name: groupName.trim(), memberIds: groupMembers });
    if (!result.success) {
      setGroupError(result.error);
      return;
    }
    setShowGroup(false);
    setGroupName("");
    setGroupMembers([]);
    await loadChannels();
    setActiveId(result.channelId);
  };

  const active = channels.find((channel) => channel.id === activeId);

  return (
    <div className="ui-page">
      <PageHeader
        title="Team Chat"
        subtitle="Direct messages and group conversations. You can message people in your scope."
        actions={
          <div className="d-flex flex-wrap gap-2">
            <Form.Select size="sm" style={{ minWidth: 220 }} value="" onChange={(e) => startDirect(e.target.value)} aria-label="Start a direct message">
              <option value="">Start a direct message…</option>
              {contacts.map((person) => (
                <option key={person.id} value={person.id}>{person.name} ({person.role})</option>
              ))}
            </Form.Select>
            {canCreateGroup && (
              <Button size="sm" variant="outline-primary" onClick={() => setShowGroup((value) => !value)}>
                <FiPlus className="me-1" /> New group
              </Button>
            )}
          </div>
        }
      />

      {showGroup && (
        <SectionCard title="New group" description="Pick members from your scope.">
          {groupError && <div className="ui-banner ui-banner-danger mb-3">{groupError}</div>}
          <Form onSubmit={createGroup} className="d-flex flex-column gap-3">
            <Form.Control size="sm" placeholder="Group name" value={groupName} onChange={(e) => setGroupName(e.target.value)} maxLength={80} />
            <div className="d-flex flex-wrap gap-3">
              {contacts.map((person) => (
                <Form.Check
                  key={person.id}
                  type="checkbox"
                  id={`member-${person.id}`}
                  label={`${person.name} (${person.role})`}
                  checked={groupMembers.includes(person.id)}
                  onChange={(e) => setGroupMembers((current) => (e.target.checked ? [...current, person.id] : current.filter((id) => id !== person.id)))}
                />
              ))}
            </div>
            <div className="d-flex gap-2">
              <Button type="submit" size="sm">Create group</Button>
              <Button type="button" size="sm" variant="outline-secondary" onClick={() => setShowGroup(false)}>Cancel</Button>
            </div>
          </Form>
        </SectionCard>
      )}

      {loading ? (
        <SectionCard><LoadingState label="Loading conversations…" /></SectionCard>
      ) : error ? (
        <SectionCard><ErrorState title="Chat could not load" message={error} onRetry={loadChannels} /></SectionCard>
      ) : (
        <div className="row g-3">
          <div className="col-md-4">
            <SectionCard title="Conversations">
              {channels.length === 0 ? (
                <EmptyState title="No conversations yet" message="Start a direct message from the menu above." />
              ) : (
                <div className="list-group">
                  {channels.map((channel) => (
                    <button
                      key={channel.id}
                      type="button"
                      className={`list-group-item list-group-item-action d-flex justify-content-between align-items-start ${channel.id === activeId ? "active" : ""}`}
                      onClick={() => setActiveId(channel.id)}
                    >
                      <span className="me-2 text-truncate">
                        <span className="d-block fw-semibold">
                          {channel.kind === "group" || channel.kind === "org" ? <FiUsers className="me-1" /> : <FiMessageCircle className="me-1" />}
                          {channel.title}
                        </span>
                        <small className="d-block text-truncate">{channel.last_message || "No messages yet"}</small>
                      </span>
                      {channel.unread > 0 && <span className="badge bg-danger rounded-pill">{channel.unread}</span>}
                    </button>
                  ))}
                </div>
              )}
            </SectionCard>
          </div>
          <div className="col-md-8">
            <SectionCard title={active ? active.title : "Select a conversation"} description={active ? active.kind : undefined}>
              {!active ? (
                <EmptyState title="Nothing selected" message="Choose a conversation on the left." />
              ) : (
                <>
                  <div ref={listRef} style={{ height: 380, overflowY: "auto" }} className="mb-3 d-flex flex-column gap-2">
                    {messages.length === 0 && <p className="ui-value ui-value-muted">No messages yet. Say hello.</p>}
                    {messages.map((message) => {
                      const mine = message.sender_id === user?.id;
                      return (
                        <div key={message.id} className={`d-flex ${mine ? "justify-content-end" : "justify-content-start"}`}>
                          <div className={`rounded px-3 py-2 ${mine ? "bg-primary text-white" : "bg-light"}`} style={{ maxWidth: "80%" }}>
                            {!mine && <div className="small fw-semibold">{message.sender_name}</div>}
                            <div style={{ whiteSpace: "pre-wrap" }}>{message.body}</div>
                            <div className="small opacity-75">{formatTime(message.created_at)}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {sendError && <div className="ui-banner ui-banner-danger mb-2">{sendError}</div>}
                  <Form onSubmit={send} className="d-flex gap-2">
                    <Form.Control
                      size="sm"
                      placeholder="Write a message"
                      value={draft}
                      maxLength={4000}
                      onChange={(e) => setDraft(e.target.value)}
                      aria-label="Message"
                    />
                    <Button type="submit" size="sm" disabled={sending || !draft.trim()}>
                      <FiSend className="me-1" /> Send
                    </Button>
                  </Form>
                </>
              )}
            </SectionCard>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChatPage;
