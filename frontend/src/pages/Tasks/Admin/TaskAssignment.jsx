import React, { useEffect, useRef, useState } from "react";
import { api, apiCall } from "../../../api";
import { Alert, Button, Form, Row, Col, Spinner } from "react-bootstrap";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";

const TaskAssignment = () => {
  const [groups, setGroups] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState("");
  const [employees, setEmployees] = useState([]);
  const [selectedEmployees, setSelectedEmployees] = useState([]);
  const [entireGroup, setEntireGroup] = useState(false);
  const [priority, setPriority] = useState("medium");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskNote, setTaskNote] = useState("");
  const [deadline, setDeadline] = useState("");
  const [taskFiles, setTaskFiles] = useState([]);
  const [message, setMessage] = useState(null);
  const [loading, setLoading] = useState(false);

  const fileInputRef = useRef(null);

  useEffect(() => {
    apiCall("GET", "/groups/view.php")
      .then((res) => {
        if (res.data.success) {
          setGroups(res.data.groups);
        } else {
          setMessage({ type: "error", text: res.data.message });
        }
      })
      .catch(() => setMessage({ type: "error", text: "Failed to load groups" }));
  }, []);

  useEffect(() => {
    if (!selectedGroup || entireGroup) {
      setEmployees([]);
      setSelectedEmployees([]);
      return;
    }
    apiCall("POST", "/employees/fetchGroupEmployees.php", { body: { group_id: selectedGroup } })
      .then((res) => {
        if (res.data.success) {
          setEmployees(res.data.employees);
        } else {
          setEmployees([]);
          setMessage({ type: "error", text: res.data.message });
        }
      })
      .catch(() => setMessage({ type: "error", text: "Failed to load employees" }));
  }, [selectedGroup, entireGroup]);

  const toggleEmployee = (id) => {
    setSelectedEmployees((prev) =>
      prev.includes(id) ? prev.filter((e) => e !== id) : [...prev, id]
    );
  };

  const handleFileChange = (e) => {
    setTaskFiles(Array.from(e.target.files || []));
  };

  const uploadFiles = async (taskIds) => {
    for (const taskId of taskIds) {
      for (const file of taskFiles) {
        await api.uploadTaskAttachment(taskId, file);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!selectedGroup || !taskTitle || !deadline) {
      setMessage({ type: "error", text: "Group, task title and deadline are required" });
      return;
    }
    if (!entireGroup && selectedEmployees.length === 0) {
      setMessage({ type: "error", text: "Select employees or assign to the entire group" });
      return;
    }

    setLoading(true);
    setMessage(null);

    const dueDate = deadline ? deadline.toISOString().slice(0, 10) : null;
    const payload = {
      title: taskTitle,
      description: taskNote,
      priority,
      due_date: dueDate,
    };

    const results = entireGroup
      ? [await api.assignTask({ ...payload, group_id: selectedGroup })]
      : await Promise.all(
          selectedEmployees.map((employeeId) =>
            api.assignTask({ ...payload, assigned_to: employeeId })
          )
        );

    const failures = results.filter((result) => !result.success);

    if (failures.length === 0) {
      const taskIds = results.flatMap((result) => result.task_ids || []);
      if (taskFiles.length && taskIds.length) {
        await uploadFiles(taskIds);
      }
      const fileNote = taskFiles.length
        ? ` ${taskFiles.length} attachment${taskFiles.length === 1 ? "" : "s"} uploaded.`
        : "";
      setMessage({
        type: "success",
        text: `Task assigned to ${taskIds.length} employee${taskIds.length === 1 ? "" : "s"}.${fileNote}`,
      });
      setSelectedGroup("");
      setEmployees([]);
      setSelectedEmployees([]);
      setTaskTitle("");
      setTaskNote("");
      setDeadline("");
      setTaskFiles([]);
      setEntireGroup(false);
      setPriority("medium");
      if (fileInputRef.current) {
        fileInputRef.current.value = null;
      }
    } else {
      setMessage({
        type: "error",
        text: failures[0].error || "Some assignments failed",
      });
    }
    setLoading(false);
  };

  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => setMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  return (
    <div>
      <h3 className="ui-card-title mb-3">Assign a new task</h3>
      {message && (
        <Alert
          variant={message.type === "success" ? "success" : "danger"}
          dismissible
          onClose={() => setMessage(null)}
        >
          {message.text}
        </Alert>
      )}
      <Form onSubmit={handleSubmit}>
        <Row className="g-3">
          <Col md={6}>
            <Form.Group className="mb-3">
              <Form.Label className="ui-label">Group</Form.Label>
              <Form.Select
                className="custom-select-fix"
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value)}
                required
              >
                <option value="">-- Select group --</option>
                {(groups || []).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.group_name || g.name}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>
          </Col>
          <Col md={6}>
            <Form.Group className="mb-3">
              <Form.Label className="ui-label">Priority</Form.Label>
              <Form.Select value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </Form.Select>
            </Form.Group>
          </Col>
        </Row>

        <Form.Check
          type="checkbox"
          id="assign-entire-group"
          className="mb-3"
          label="Assign to the entire group (one task per member)"
          checked={entireGroup}
          onChange={(e) => setEntireGroup(e.target.checked)}
          disabled={!selectedGroup}
        />

        {!entireGroup && (employees || []).length > 0 && (
          <Form.Group className="mb-3">
            <Form.Label className="ui-label">Select employees</Form.Label>
            <div className="border rounded p-2" style={{ maxHeight: "200px", overflowY: "auto" }}>
              {(employees || []).map((emp) => (
                <div key={emp.id}>
                  <Form.Check
                    type="checkbox"
                    label={`${emp.first_name} ${emp.last_name}`}
                    checked={selectedEmployees.includes(emp.id)}
                    onChange={() => toggleEmployee(emp.id)}
                  />
                </div>
              ))}
            </div>
          </Form.Group>
        )}

        <Row className="g-3">
          <Col md={6}>
            <Form.Group className="mb-3">
              <Form.Label className="ui-label">Task title</Form.Label>
              <Form.Control
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                required
              />
            </Form.Group>
          </Col>
          <Col md={6}>
            <Form.Group className="mb-3">
              <Form.Label className="ui-label d-block">Deadline</Form.Label>
              <DatePicker
                selected={deadline}
                onChange={(date) => setDeadline(date)}
                dateFormat="yyyy-MM-dd"
                className="form-control"
                placeholderText="Select a date"
                required
              />
            </Form.Group>
          </Col>
        </Row>

        <Form.Group className="mb-3">
          <Form.Label className="ui-label">Task note</Form.Label>
          <Form.Control
            as="textarea"
            rows={3}
            value={taskNote}
            onChange={(e) => setTaskNote(e.target.value)}
          />
        </Form.Group>

        <Form.Group className="mb-3">
          <Form.Label className="ui-label">Attach files</Form.Label>
          <Form.Control
            type="file"
            multiple
            onChange={handleFileChange}
            ref={fileInputRef}
            accept=".pdf,.png,.jpg,.jpeg,.txt,.docx,.xlsx"
          />
          <Form.Text className="ui-label">PDF, images, text, DOCX or XLSX up to 5 MB each.</Form.Text>
        </Form.Group>

        <Button type="submit" disabled={loading}>
          {loading ? <Spinner animation="border" size="sm" /> : "Assign task"}
        </Button>
      </Form>
    </div>
  );
};

export default TaskAssignment;
