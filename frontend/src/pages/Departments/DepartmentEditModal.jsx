import React, { useEffect, useState } from "react";
import { api, apiCall } from "../../api";
import { Alert, Button, Form, Modal } from "react-bootstrap";

const DepartmentEditModal = ({ show, handleClose, departmentData, refreshDepartments }) => {
  const [name, setName] = useState(departmentData.name || "");
  const [description, setDescription] = useState(departmentData.description || "");
  const [headId, setHeadId] = useState(departmentData.head_id || "");
  const [managers, setManagers] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    setName(departmentData.name || "");
    setDescription(departmentData.description || "");
    setHeadId(departmentData.head_id || "");
    setError("");
  }, [departmentData]);

  useEffect(() => {
    if (!show) return;
    api.getOrgOptions().then(({ data }) => setManagers(data.managers || []));
  }, [show]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!name.trim()) return setError("Department name is required.");
    const res = await apiCall("POST", "/department/edit.php", {
      body: {
        id: departmentData.id,
        name: name.trim(),
        description,
        head_id: headId ? Number(headId) : null,
      },
    });
    if (!res.data.success) return setError(res.data.message || "Failed to update department.");
    refreshDepartments();
    handleClose();
  };

  return (
    <Modal show={show} onHide={handleClose}>
      <Form onSubmit={handleSubmit}>
        <Modal.Header closeButton>
          <Modal.Title>Edit department</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {error && <Alert variant="danger">{error}</Alert>}
          <Form.Group className="mb-3">
            <Form.Label>Department name</Form.Label>
            <Form.Control type="text" value={name} onChange={(e) => setName(e.target.value)} />
          </Form.Group>
          <Form.Group className="mb-3">
            <Form.Label>Description</Form.Label>
            <Form.Control as="textarea" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Form.Group>
          <Form.Group>
            <Form.Label>Department head</Form.Label>
            <Form.Select value={headId} onChange={(e) => setHeadId(e.target.value)}>
              <option value="">No head assigned</option>
              {managers.map((manager) => <option key={manager.id} value={manager.id}>{manager.name} ({manager.employee_id})</option>)}
            </Form.Select>
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={handleClose}>Cancel</Button>
          <Button type="submit" variant="primary">Update</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
};

export default DepartmentEditModal;
