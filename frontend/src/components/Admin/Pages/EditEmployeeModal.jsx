import React, { useEffect, useState } from "react";
import { Modal, Form, Button } from "react-bootstrap";
import { api } from "../../../api";
import DefaultAvatar from "../../Employee/DefaultAvatar";

const EditEmployeeModal = ({
  show,
  onHide,
  employee,
  departments,
  fetchEmployees,
  BASE_URL,
}) => {
  const [step, setStep] = useState(1);
  const [, setSelectedImage] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);

  const [options, setOptions] = useState({ managers: [], branches: [], batches: [] });
  const [formValues, setFormValues] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    address: "",
    emergency_name: "",
    emergency_phone: "",
    emergency_relation: "",
    department_id: "",
    manager_id: "",
    branch_id: "",
    batch_id: "",
  });

  useEffect(() => {
    if (!show) return;
    api.getOrgOptions().then(({ data }) => setOptions(data));
  }, [show]);

  useEffect(() => {
    if (employee) {
      const nameParts = String(employee.name || "").trim().split(/\s+/);
      setFormValues({
        first_name: employee.first_name ?? nameParts[0] ?? "",
        last_name: employee.last_name ?? nameParts.slice(1).join(" "),
        email: employee.email || "",
        phone: employee.phone || "",
        address: employee.address || "",
        emergency_name: employee.emergency_name || "",
        emergency_phone: employee.emergency_phone || employee.emergency_contact || "",
        emergency_relation: employee.emergency_relation || "",
        department_id: employee.department_id || "",
        manager_id: employee.manager_id || "",
        branch_id: employee.branch_id || "",
        batch_id: employee.batch_id || "",
      });
      setSelectedImage(null);
      setPreviewImage(null);
      setStep(1);
    }
  }, [employee]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormValues({ ...formValues, [name]: value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = {
      id: employee.id,
      name: `${formValues.first_name} ${formValues.last_name}`.trim(),
      email: formValues.email,
      phone: formValues.phone,
      address: formValues.address,
      emergency_contact: formValues.emergency_phone,
      department_id: formValues.department_id || null,
      manager_id: formValues.manager_id || null,
      branch_id: formValues.branch_id || null,
      batch_id: formValues.batch_id || null,
    };
    const { success, error } = await api.updateEmployee(payload);
    if (success) {
      fetchEmployees();
      onHide();
    } else {
      alert(error || "Update failed");
    }
  };

  if (!employee) return null;

  return (
    <Modal show={show} onHide={onHide} size="lg">
      <Modal.Header closeButton>
        <Modal.Title>Edit Employee</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <Form onSubmit={handleSubmit}>
          {/* -------- Step 1: Basic Info -------- */}
          {step === 1 && (
            <>
              <Form.Group className="mb-3">
                <Form.Label>First Name</Form.Label>
                <Form.Control
                  name="first_name"
                  value={formValues.first_name}
                  onChange={handleChange}
                />
              </Form.Group>

              <Form.Group className="mb-3">
                <Form.Label>Last Name</Form.Label>
                <Form.Control
                  name="last_name"
                  value={formValues.last_name}
                  onChange={handleChange}
                />
              </Form.Group>

              <Form.Group className="mb-3">
                <Form.Label>Email</Form.Label>
                <Form.Control
                  name="email"
                  type="email"
                  value={formValues.email}
                  onChange={handleChange}
                />
              </Form.Group>

              <Form.Group className="mb-3">
                <Form.Label>Phone</Form.Label>
                <Form.Control
                  name="phone"
                  value={formValues.phone}
                  onChange={handleChange}
                />
              </Form.Group>

              <Form.Group className="mb-3">
                <Form.Label>Address</Form.Label>
                <Form.Control
                  name="address"
                  as="textarea"
                  rows={2}
                  value={formValues.address}
                  onChange={handleChange}
                />
              </Form.Group>

              <Form.Group className="mb-3">
                <Form.Label>Department</Form.Label>
                <Form.Select
                  name="department_id"
                  value={formValues.department_id}
                  onChange={handleChange}
                >
                  <option value="">-- Select Department --</option>
                  {(departments || []).map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name}
                    </option>
                  ))}
                </Form.Select>
              </Form.Group>

              <Form.Group className="mb-3">
                <Form.Label>Reporting manager</Form.Label>
                <Form.Select name="manager_id" value={formValues.manager_id} onChange={handleChange}>
                  <option value="">No manager</option>
                  {options.managers.map((manager) => (
                    <option key={manager.id} value={manager.id}>{manager.name} ({manager.employee_id})</option>
                  ))}
                </Form.Select>
              </Form.Group>

              <Form.Group className="mb-3">
                <Form.Label>Branch</Form.Label>
                <Form.Select name="branch_id" value={formValues.branch_id} onChange={handleChange}>
                  <option value="">No branch</option>
                  {options.branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>{branch.name}</option>
                  ))}
                </Form.Select>
              </Form.Group>

              <Form.Group className="mb-3">
                <Form.Label>Batch</Form.Label>
                <Form.Select name="batch_id" value={formValues.batch_id} onChange={handleChange}>
                  <option value="">No batch</option>
                  {options.batches.map((batch) => (
                    <option key={batch.id} value={batch.id}>{batch.name}</option>
                  ))}
                </Form.Select>
              </Form.Group>
            </>
          )}

          {/* -------- Step 2: Emergency & Image -------- */}
          {step === 2 && (
            <>
              <Form.Group className="mb-3">
                <Form.Label>Emergency Contact Name</Form.Label>
                <Form.Control
                  name="emergency_name"
                  value={formValues.emergency_name}
                  onChange={handleChange}
                />
              </Form.Group>

              <Form.Group className="mb-3">
                <Form.Label>Emergency Contact Phone</Form.Label>
                <Form.Control
                  name="emergency_phone"
                  value={formValues.emergency_phone}
                  onChange={handleChange}
                />
              </Form.Group>

              <Form.Group className="mb-3">
                <Form.Label>Emergency Contact Relation</Form.Label>
                <Form.Control
                  name="emergency_relation"
                  value={formValues.emergency_relation}
                  onChange={handleChange}
                />
              </Form.Group>

              <Form.Group controlId="formImage" className="mb-3">
                <Form.Label>Profile Image</Form.Label>
                {previewImage ? (
                  <img
                    src={previewImage}
                    alt="Preview"
                    style={{
                      width: "100px",
                      height: "100px",
                      objectFit: "cover",
                      display: "block",
                      marginBottom: "10px",
                    }}
                  />
                ) : employee.photo && (employee.photo.startsWith("data:") || employee.photo.startsWith("http")) ? (
                  <img
                    src={employee.photo}
                    alt="Current"
                    style={{
                      width: "100px",
                      height: "100px",
                      objectFit: "cover",
                      display: "block",
                      marginBottom: "10px",
                    }}
                  />
                ) : employee.image ? (
                  <img
                    src={`${BASE_URL}backend/assets/uploads/employee/${employee.image}`}
                    alt="Current"
                    style={{
                      width: "100px",
                      height: "100px",
                      objectFit: "cover",
                      display: "block",
                      marginBottom: "10px",
                    }}
                  />
                ) : (
                  <DefaultAvatar gender={employee.gender} status={employee.status} size={100} />
                )}

                <Form.Control
                  type="file"
                  accept="image/*"
                  name="image"
                  onChange={(e) => {
                    const file = e.target.files[0];
                    setSelectedImage(file);
                    setPreviewImage(URL.createObjectURL(file));
                  }}
                />
              </Form.Group>
            </>
          )}

          {/* -------- Navigation Buttons -------- */}
          <div className="d-flex justify-content-between">
            {step > 1 && (
              <Button variant="secondary" onClick={() => setStep(step - 1)}>
                Previous
              </Button>
            )}
            {step < 2 && (
              <Button variant="primary" onClick={() => setStep(step + 1)}>
                Next
              </Button>
            )}
            {step === 2 && (
              <Button type="submit" variant="success">
                Save Changes
              </Button>
            )}
          </div>
        </Form>
      </Modal.Body>
    </Modal>
  );
};

export default EditEmployeeModal;
