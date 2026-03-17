import ApprovalFlow from '@/components/admin/ApprovalFlow';

const ZSMApprovalsPage = () => (
  <ApprovalFlow
    pendingStatus="pending_zsm"
    approvedStatus="locked"
    signatureField="zsm_signed_photo_url"
    roleLabel="manager"
    lockOnApprove
  />
);

export default ZSMApprovalsPage;
