import ApprovalFlow from '@/components/admin/ApprovalFlow';

const SupervisorApprovalsPage = () => (
  <ApprovalFlow
    pendingStatus="pending_se"
    approvedStatus="pending_zsm"
    signatureField="se_signed_photo_url"
    roleLabel="supervisor"
  />
);

export default SupervisorApprovalsPage;
