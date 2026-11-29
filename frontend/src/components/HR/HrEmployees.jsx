import React, { useState } from "react";
import EmployeesContent from "../Admin/EmployeesContent";
import EmployeeRegistrationModal from "../../pages/Employee/EmployeeRegistrationModal";

const HrEmployees = () => {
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

export default HrEmployees;
