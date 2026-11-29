import React, { useState } from 'react';
import { Form, Button, Alert } from 'react-bootstrap';
import { FiMail, FiPhone, FiMapPin, FiSend } from 'react-icons/fi';
import '../pages/PublicPages.css';

const Contact = () => {
  const [formData, setFormData] = useState({ name: "", email: "", message: "" });
  const [submitted, setSubmitted] = useState(false);

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <div className="public-shell">
      <section className="public-hero">
        <span className="public-eyebrow">Contact us</span>
        <h1 className="public-title">We'd love to hear from you</h1>
        <p className="public-subtitle">
          Questions about Desk.in, a demo request, or help getting your team onboarded? Send us a note.
        </p>
      </section>

      <div className="public-wrap">
        <div className="contact-layout">
          <aside className="contact-info-card">
            <h3>Get in touch</h3>
            <p>Our team usually replies within one business day.</p>
            <ul className="contact-info-list">
              <li><FiMail /> hello@desk.in</li>
              <li><FiPhone /> +1 (555) 012-3456</li>
              <li><FiMapPin /> 100 Workspace Ave, Suite 200</li>
            </ul>
          </aside>

          <div className="contact-form-card">
            {submitted && (
              <Alert variant="success" className="py-2">Thanks for reaching out! We will get back to you soon.</Alert>
            )}

            <Form onSubmit={handleSubmit}>
              <Form.Group className="mb-3" controlId="contactName">
                <Form.Label>Name</Form.Label>
                <Form.Control
                  type="text"
                  placeholder="Your name"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  required
                />
              </Form.Group>

              <Form.Group className="mb-3" controlId="contactEmail">
                <Form.Label>Email</Form.Label>
                <Form.Control
                  type="email"
                  placeholder="you@company.com"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                />
              </Form.Group>

              <Form.Group className="mb-3" controlId="contactMessage">
                <Form.Label>Message</Form.Label>
                <Form.Control
                  as="textarea"
                  rows={4}
                  placeholder="How can we help?"
                  name="message"
                  value={formData.message}
                  onChange={handleChange}
                  required
                />
              </Form.Group>

              <Button variant="primary" type="submit" className="d-inline-flex align-items-center gap-2 w-100 justify-content-center">
                <FiSend />
                Send message
              </Button>
            </Form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Contact;
