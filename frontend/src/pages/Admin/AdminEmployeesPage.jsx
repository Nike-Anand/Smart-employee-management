import React, { useState } from "react";
import EmployeesContent from "../../components/Admin/EmployeesContent";
import EmployeeRegistrationModal from "../Employee/EmployeeRegistrationModal";

const AdminEmployeesPage = () => {
  const [showModal, setShowModal] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  return (
    <>
      <EmployeesContent reloadToken={reloadToken} setShowEmployeeModal={setShowModal} />
      <EmployeeRegistrationModal
        show={showModal}
        handleClose={() => {
          setShowModal(false);
          setReloadToken((token) => token + 1);
        }}
      />
    </>
  );
};

export default AdminEmployeesPage;
