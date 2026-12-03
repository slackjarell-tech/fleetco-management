import bcrypt from 'bcryptjs';
import {
  createEntity,
  createUser,
  filterEntities,
  findUserByEmail,
  findUserById,
  generateNextDriverNumber,
  isDriverNumberTaken,
  getUserRowByEmail,
  getEntity,
  updateUser,
  updateEntity,
  deleteEntity,
  listEntities,
  listUsers,
  nowIso,
} from './db.js';
import {
  canCreateFleetCoEmployees,
  canManageCustomerTeam,
  canAssignCustomerRole,
  CUSTOMER_TEAM_ROLES,
  CUSTOMER_LEGACY_ROLE,
  defaultSidebarModulesForRole,
  normalizeCustomerRole,
  canProvisionCustomers,
  isFleetCoInternal,
  subscriptionAmount,
  SUBSCRIPTION_PLANS,
  DEFAULT_SUBSCRIPTION_PLAN,
  unitCountFromCustomer,
  FLEETCO_EMAIL_DOMAIN,
  canManageDomainEmails,
  canGrantEmployeeEmailAccess,
  normalizeFleetCoEmail,
  isFleetCoDomainEmail,
} from './roles.js';
import {
  computeNextDueDate,
  getBillingSnapshot,
  formatCountdown,
  reminderTypeForDays,
  REMINDER_THRESHOLDS,
} from './billing.js';
import {
  normalizeNotificationPrefs,
  getCustomerNotificationPrefs,
  shouldSendCustomerNotification,
  NOTIFICATION_TYPE_TO_PREF,
} from './notificationPreferences.js';
import { sendWelcomeSignupEmail } from './customerEmails.js';
import { sendInquiryNotificationEmail } from './inquiryEmails.js';
import { getEmailConfigStatus, sendEmail as sendEmailDirect } from './email.js';
import { vehiclePartsLookup, accessorySerialLookup } from './vehiclePartsLookup.js';
import { isDriverCapableUser, ensureDriverNumber } from './driverAccess.js';
import { stampCustomerNumber } from './entityNumbers.js';
import { isBrokerAccount } from './brokerAccounts.js';
import { isDualCameraEnabledForCustomer } from './driverMediaAccess.js';
import { issueSetPasswordUrl } from './passwordResetRequest.js';
import { generateSecureTempPassword } from './securePassword.js';
import {
  assertNotDemotingMasterOwner,
  isMasterOwnerEmail,
  MASTER_OWNER_EMAIL,
  ownerSidebarModules,
} from './ownerAccess.js';

const SIM_ROUTES = [
  { name: 'I-80 Westbound', id: 'sim_driver_01', userName: '👤 Mike R. (Sim)', steps: [
    { lat: 41.8827, lng: -87.6233 }, { lat: 41.6005, lng: -88.2025 }, { lat: 41.5250, lng: -90.5786 },
    { lat: 41.6611, lng: -93.6120 }, { lat: 41.2565, lng: -95.9345 }, { lat: 40.8082, lng: -96.6990 },
    { lat: 40.5865, lng: -105.1139 }, { lat: 39.7392, lng: -104.9903 }, { lat: 40.7608, lng: -111.8910 },
    { lat: 39.5296, lng: -119.8138 }, { lat: 38.5816, lng: -121.4944 }, { lat: 37.7749, lng: -122.4194 },
  ]},
  { name: 'I-10 Eastbound', id: 'sim_driver_02', userName: '👤 Carlos V. (Sim)', steps: [
    { lat: 34.0522, lng: -118.2437 }, { lat: 33.7490, lng: -117.7645 }, { lat: 33.4484, lng: -112.0740 },
    { lat: 32.2217, lng: -110.9265 }, { lat: 31.7619, lng: -106.4850 }, { lat: 29.4241, lng: -98.4936 },
    { lat: 29.7604, lng: -95.3698 }, { lat: 30.4515, lng: -91.1871 }, { lat: 30.3322, lng: -87.2222 },
    { lat: 30.3322, lng: -81.6557 },
  ]},
  { name: 'I-95 Northbound', id: 'sim_driver_03', userName: '👤 Lisa T. (Sim)', steps: [
    { lat: 25.7617, lng: -80.1918 }, { lat: 26.7153, lng: -80.0534 }, { lat: 28.5383, lng: -81.3792 },
    { lat: 30.3322, lng: -81.6557 }, { lat: 32.0809, lng: -81.0912 }, { lat: 33.7490, lng: -84.3880 },
    { lat: 35.2271, lng: -80.8431 }, { lat: 37.5407, lng: -77.4360 }, { lat: 38.9072, lng: -77.0369 },
    { lat: 39.9526, lng: -75.1652 }, { lat: 40.7128, lng: -74.0060 },
  ]},
  { name: 'I-5 Northbound', id: 'sim_driver_04', userName: '👤 Dave K. (Sim)', steps: [
    { lat: 32.7157, lng: -117.1611 }, { lat: 34.0522, lng: -118.2437 }, { lat: 36.7372, lng: -119.7871 },
    { lat: 37.3382, lng: -121.8863 }, { lat: 37.7749, lng: -122.4194 }, { lat: 38.5816, lng: -121.4944 },
    { lat: 45.5152, lng: -122.6784 }, { lat: 47.6062, lng: -122.3321 },
  ]},
];

export async function invokeFunction(name, body, user, ctx = null) {
  // All function invocations require a signed-in user (route also uses requireAuth).
  if (!user) {
    const err = new Error('Unauthorized');
    err.status = 401;
    throw err;
  }

  switch (name) {
    case 'decodeVin':
      return decodeVin(body);
    case 'vehiclePartsLookup':
      return vehiclePartsLookup(body, user);
    case 'accessorySerialLookup':
      return accessorySerialLookup(body, user);
    case 'submitInquiry':
      return submitInquiry(body);
    case 'upgradeUserRole':
      return upgradeUserRole(body, user);
    case 'createUserAccount':
      return createUserAccount(body, user);
    case 'provisionCustomer':
      return provisionCustomer(body, user);
    case 'sendCustomerTestLogin':
      return sendCustomerTestLogin(body, user);
    case 'sendCustomerWelcomeEmail':
      return sendCustomerWelcomeEmail(body, user);
    case 'getCustomerNotificationPrefs':
      return getCustomerNotificationPrefsForUser(user);
    case 'updateCustomerNotificationPrefs':
      return updateCustomerNotificationPrefs(body, user);
    case 'getBillingAlerts':
      return getBillingAlerts(body, user);
    case 'recordCustomerPayment':
      return recordCustomerPayment(body, user);
    case 'setCustomerPause':
      return setCustomerPause(body, user);
    case 'parseDeliveryBarcode': {
      const { parseDeliveryBarcodeHandler } = await import('./deliveryRouting.js');
      return parseDeliveryBarcodeHandler(body, user);
    }
    case 'addDeliveryStopFromScan': {
      const { addDeliveryStopFromScan } = await import('./deliveryRouting.js');
      return addDeliveryStopFromScan(body, user);
    }
    case 'scanDeliveryPackage': {
      const { scanDeliveryPackage } = await import('./deliveryRouting.js');
      return scanDeliveryPackage(body, user);
    }
    case 'parseDeliveryLabel': {
      const { parseDeliveryLabelHandler } = await import('./deliveryRouting.js');
      return parseDeliveryLabelHandler(body, user);
    }
    case 'optimizeDeliveryRoute': {
      const { optimizeDeliveryRoute } = await import('./deliveryRouting.js');
      return optimizeDeliveryRoute(body, user);
    }
    case 'updateCustomerDeliverySettings': {
      const { updateCustomerDeliverySettings } = await import('./deliveryRouting.js');
      return updateCustomerDeliverySettings(body, user);
    }
    case 'getCustomerDeliverySettings': {
      const { getCustomerDeliverySettingsHandler } = await import('./deliveryRouting.js');
      return getCustomerDeliverySettingsHandler(body, user);
    }
    case 'geocodeDeliveryRoute': {
      const { geocodeDeliveryRoute } = await import('./deliveryRouting.js');
      return geocodeDeliveryRoute(body, user);
    }
    case 'createZipTerritory': {
      const { createZipTerritory } = await import('./zipTerritories.js');
      return createZipTerritory(body, user);
    }
    case 'updateZipTerritory': {
      const { updateZipTerritory } = await import('./zipTerritories.js');
      return updateZipTerritory(body, user);
    }
    case 'resolveZipTerritory': {
      const { resolveZipTerritoryShape } = await import('./zipTerritories.js');
      return resolveZipTerritoryShape(body?.zip_codes || body?.zips || body?.zip_text);
    }
    case 'importDeliveryManifest': {
      const { importDeliveryManifest } = await import('./deliveryRouting.js');
      return importDeliveryManifest(body, user);
    }
    case 'hookTrailer': {
      const { hookTrailer } = await import('./trailerEquipment.js');
      return hookTrailer(body, user);
    }
    case 'unhookTrailer': {
      const { unhookTrailer } = await import('./trailerEquipment.js');
      return unhookTrailer(body, user);
    }
    case 'listTrailerAssignments': {
      const { listTrailerAssignments } = await import('./trailerEquipment.js');
      return listTrailerAssignments(body, user);
    }
    case 'startDashcamSession':
      return startDashcamSession(body, user);
    case 'captureDashcamFrame':
      return captureDashcamFrame(body, user);
    case 'stopDashcamSession':
      return stopDashcamSession(body, user);
    case 'getLiveDashcamFeeds': {
      const { getLiveDashcamFeedsHandler } = await import('./drivingSafetyAi.js');
      return getLiveDashcamFeedsHandler(body, user, ctx);
    }
    case 'startLiveVideoStream': {
      const { startLiveVideoStream } = await import('./liveStream.js');
      return startLiveVideoStream(body, user);
    }
    case 'stopLiveVideoStream': {
      const { stopLiveVideoStream } = await import('./liveStream.js');
      return stopLiveVideoStream(body, user);
    }
    case 'getMyLiveVideoSession': {
      const { getMyLiveVideoSession } = await import('./liveStream.js');
      return getMyLiveVideoSession(body, user);
    }
    case 'getLiveVideoViewerToken': {
      const { getLiveVideoViewerToken } = await import('./liveStream.js');
      return getLiveVideoViewerToken(body, user, ctx);
    }
    case 'listActiveLiveVideoSessions': {
      const { listActiveLiveVideoSessions } = await import('./liveStream.js');
      return listActiveLiveVideoSessions(body, user, ctx);
    }
    case 'registerLiveVideoRecording': {
      const { registerLiveVideoRecording } = await import('./liveStream.js');
      return registerLiveVideoRecording(body, user);
    }
    case 'listLiveVideoRecordings': {
      const { listLiveVideoRecordings } = await import('./liveStream.js');
      return listLiveVideoRecordings(body, user, ctx);
    }
    case 'archiveLiveVideoRecording': {
      const { archiveLiveVideoRecording } = await import('./liveStream.js');
      return archiveLiveVideoRecording(body, user, ctx);
    }
    case 'getLiveVideoRecording': {
      const { getLiveVideoRecording } = await import('./liveStream.js');
      return getLiveVideoRecording(body, user, ctx);
    }
    case 'updateLiveVideoRecordingReview': {
      const { updateLiveVideoRecordingReview } = await import('./liveStream.js');
      return updateLiveVideoRecordingReview(body, user, ctx);
    }
    case 'shareLiveVideoRecordingWithDriver': {
      const { shareLiveVideoRecordingWithDriver } = await import('./liveStream.js');
      return shareLiveVideoRecordingWithDriver(body, user, ctx);
    }
    case 'unshareLiveVideoRecordingWithDriver': {
      const { unshareLiveVideoRecordingWithDriver } = await import('./liveStream.js');
      return unshareLiveVideoRecordingWithDriver(body, user, ctx);
    }
    case 'listDriverSharedRecordings': {
      const { listDriverSharedRecordings } = await import('./liveStream.js');
      return listDriverSharedRecordings(body, user);
    }
    case 'requestLiveVideoForDriver': {
      const { requestLiveVideoForDriver } = await import('./liveStream.js');
      return requestLiveVideoForDriver(body, user, ctx);
    }
    case 'getPendingLiveVideoRequest': {
      const { getPendingLiveVideoRequest } = await import('./liveStream.js');
      return getPendingLiveVideoRequest(body, user);
    }
    case 'cancelLiveVideoRequest': {
      const { cancelLiveVideoRequest } = await import('./liveStream.js');
      return cancelLiveVideoRequest(body, user, ctx);
    }
    case 'listDriversForLiveVideo': {
      const { listDriversForLiveVideo } = await import('./liveStream.js');
      return listDriversForLiveVideo(body, user, ctx);
    }
    case 'registerLiveVideoChunk': {
      const { registerLiveVideoChunk } = await import('./liveStream.js');
      return registerLiveVideoChunk(body, user);
    }
    case 'registerLiveVideoPreviewFrame': {
      const { registerLiveVideoPreviewFrame } = await import('./liveStream.js');
      return registerLiveVideoPreviewFrame(body, user);
    }
    case 'getLiveVideoPreview': {
      const { getLiveVideoPreview } = await import('./liveStream.js');
      return getLiveVideoPreview(body, user, ctx);
    }
    case 'getLiveKitSetupStatus': {
      const { getLiveKitSetupStatus } = await import('./liveKitSettings.js');
      return getLiveKitSetupStatus();
    }
    case 'saveLiveKitSettings': {
      const { saveLiveKitSettings } = await import('./liveKitSettings.js');
      return saveLiveKitSettings(body, user);
    }
    case 'createDomainEmail':
      return createDomainEmail(body, user);
    case 'simulateDrivers':
      return simulateDrivers(body, user);
    case 'predictFuelPrices':
      return await predictFuelPrices();
    case 'reverseGeocode':
      return reverseGeocodeLocation(body);
    case 'ensureMapCatalog':
      return await ensureMapCatalog(user);
    case 'createCheckout':
      return createCheckout(body, user);
    case 'sendNotification':
      return sendNotification(body, user);
    case 'getEmailConfig':
      return getEmailConfig(user);
    case 'testEmailConfig':
      return testEmailConfig(body, user);
    case 'sendSystemEmail':
    case 'sendMaterials': {
      // Disabled: previously allowed arbitrary email / server-file exfiltration.
      const err = new Error(`${name} is disabled`);
      err.status = 403;
      throw err;
    }
    case 'notifyDvirReview':
      if (!['owner', 'executive', 'fleet_manager', 'fleet_coordinator'].includes(user.role)) {
        throw new Error('FleetCo staff required');
      }
      console.log('[dvir review]', body);
      return { success: true };
    case 'refreshFuelPrices':
      return refreshFuelPricesCatalog();
    case 'recordHosMovementEvent': {
      const { recordHosMovementEvent } = await import('./hosDutyEvents.js');
      return recordHosMovementEvent(body, user);
    }
    case 'runPortalTabAuditAndEmail': {
      if (!user || user.role !== 'owner') throw new Error('Owner access required');
      const { runPortalTabAuditAndEmail } = await import('./portalTabAudit.js');
      if (body?.stress === true) {
        const { seedDemoData } = await import('./seedDemo.js');
        seedDemoData({ stress: true, fillGaps: true, ensureDrivers: true });
      }
      return runPortalTabAuditAndEmail(body);
    }
    case 'seedDemoData': {
      if (!user || !['owner', 'executive'].includes(user.role)) throw new Error('Owner or executive access required');
      if (process.env.PURGE_DEMO_OPERATIONAL_DATA === 'true' && body?.force !== true) {
        throw new Error('Demo seeding is disabled while PURGE_DEMO_OPERATIONAL_DATA=true (pass force: true only if you intentionally want demo data back)');
      }
      const { seedDemoData, getDemoSeedSummary, getDemoDriverLogins } = await import('./seedDemo.js');
      const result = seedDemoData(body);
      const created = !!result?.created;
      let message = created
        ? (body?.flood
          ? 'Full demo flood loaded — review customer portal + all categories'
          : body?.stress
            ? 'Stress demo data loaded for portal testing'
            : body?.ensureDrivers
              ? 'Demo driver accounts ensured'
              : body?.fillGaps
                ? 'Demo gap data added for system test'
                : 'Demo data seeded successfully')
        : 'Demo data already exists — pass fillGaps: true, ensureDrivers: true, stress: true, or flood: true';
      return {
        success: true,
        created,
        message,
        drivers: body?.ensureDrivers ? getDemoDriverLogins() : undefined,
        logins: result?.logins,
        review: result?.review,
        summary: getDemoSeedSummary(),
        ...result,
      };
    }
    case 'getSltMarketingDashboard': {
      const { getMarketingDashboard } = await import('./sltMarketing.js');
      return getMarketingDashboard(user);
    }
    case 'runSltMarketingDailyReport': {
      const { runDailyLeadReport } = await import('./sltMarketing.js');
      const { assertSltMarketingAccess } = await import('./sltMarketing.js');
      assertSltMarketingAccess(user);
      return runDailyLeadReport({ force: body?.force === true });
    }
    case 'updateSltMarketingLead': {
      const { updateMarketingLead } = await import('./sltMarketing.js');
      return {
        success: true,
        item: updateMarketingLead(user, {
          inquiryId: body.inquiryId,
          lead_status: body.lead_status,
          notes: body.notes,
          assigned_to: body.assigned_to,
        }),
      };
    }
    case 'approveSltSocialPost': {
      const { approveSocialPost } = await import('./sltMarketing.js');
      return approveSocialPost(user, { postId: body.postId, publishNow: body.publishNow !== false });
    }
    case 'createBillingPortalSession': {
      const { createStripePortalSession } = await import('./stripeBilling.js');
      return createStripePortalSession(user);
    }
    case 'getSubscriptionBilling': {
      const { getCustomerBillingOverview } = await import('./stripeBilling.js');
      return getCustomerBillingOverview(user);
    }
    case 'syncStripeCheckoutSession': {
      const { syncCheckoutSession } = await import('./stripeBilling.js');
      return syncCheckoutSession(body.sessionId, user);
    }
    case 'submitBrokerApplication': {
      const { submitBrokerApplication } = await import('./brokerApplications.js');
      return submitBrokerApplication(body);
    }
    case 'listBrokerApplications': {
      const { listBrokerApplications } = await import('./brokerApplications.js');
      return { applications: listBrokerApplications(user) };
    }
    case 'updateBrokerApplicationStatus': {
      const { updateBrokerApplicationStatus } = await import('./brokerApplications.js');
      return updateBrokerApplicationStatus(user, body);
    }
    case 'submitTrialRequest': {
      const { submitTrialRequest } = await import('./trialRequests.js');
      return submitTrialRequest(body);
    }
    case 'listMarketplaceLoads': {
      const { listMarketplaceLoads } = await import('./loadMarketplace.js');
      return { loads: listMarketplaceLoads(user) };
    }
    case 'bookLoad': {
      const { bookLoad } = await import('./loadMarketplace.js');
      return bookLoad(user, body);
    }
    case 'respondToLoadBooking': {
      const { respondToLoadBooking } = await import('./loadMarketplace.js');
      return respondToLoadBooking(user, body);
    }
    case 'completeLoadWithFee': {
      const { completeLoadWithFee } = await import('./loadMarketplace.js');
      return completeLoadWithFee(user, body.loadId);
    }
    case 'exportQuickBooks': {
      const { exportQuickBooksCsv } = await import('./quickbooksExport.js');
      return exportQuickBooksCsv(user, body);
    }
    case 'getLoadFeeConnectStatus': {
      const { getConnectConfigStatus } = await import('./stripeConnect.js');
      return getConnectConfigStatus();
    }
    case 'createLoadPlatformFeeCheckout': {
      const { createLoadPlatformFeeSession } = await import('./stripeConnect.js');
      return createLoadPlatformFeeSession(user, body);
    }
    case 'getExecutiveLoadMarketplace': {
      const { getExecutiveLoadMarketplace } = await import('./loadMarketplaceExecutive.js');
      return getExecutiveLoadMarketplace(user);
    }
    case 'markCarrierPaymentSent': {
      const { markCarrierPaymentSent } = await import('./loadCarrierPayments.js');
      return markCarrierPaymentSent(user, body);
    }
    case 'confirmCarrierPaymentReceived': {
      const { confirmCarrierPaymentReceived } = await import('./loadCarrierPayments.js');
      return confirmCarrierPaymentReceived(user, body);
    }
    case 'reportCarrierPaymentMissing': {
      const { reportCarrierPaymentMissing } = await import('./loadCarrierPayments.js');
      return reportCarrierPaymentMissing(user, body);
    }
    case 'resolveCarrierPaymentDispute': {
      const { resolveCarrierPaymentDispute } = await import('./loadCarrierPayments.js');
      return resolveCarrierPaymentDispute(user, body);
    }
    case 'getBrokerPaymentCompliance': {
      const { getBrokerPaymentCompliance } = await import('./stripeCarrierPayouts.js');
      return getBrokerPaymentCompliance(user);
    }
    case 'createCarrierConnectOnboarding': {
      const { createCarrierConnectOnboarding } = await import('./stripeCarrierPayouts.js');
      return createCarrierConnectOnboarding(user);
    }
    case 'getCarrierConnectStatus': {
      const { getCarrierConnectStatus } = await import('./stripeCarrierPayouts.js');
      return getCarrierConnectStatus(user);
    }
    case 'listLoadMessages': {
      const { listLoadMessages } = await import('./loadMarketplaceExecutive.js');
      return listLoadMessages(user, body);
    }
    case 'postLoadMessage': {
      const { postLoadMessage } = await import('./loadMarketplaceExecutive.js');
      return postLoadMessage(user, body);
    }
    case 'listLoadMarketplaceEvents': {
      const { listLoadMarketplaceEvents } = await import('./loadMarketplaceAudit.js');
      return listLoadMarketplaceEvents(user, body);
    }
    case 'getSltMarketplaceOversight': {
      const { getSltMarketplaceOversight } = await import('./loadMarketplaceAudit.js');
      return getSltMarketplaceOversight(user);
    }
    case 'acknowledgeLoadBoardFee': {
      const { acknowledgeLoadBoardFee } = await import('./loadBoardFeeAcknowledgment.js');
      requireLoadBoardFeeAcknowledgment(body);
      return acknowledgeLoadBoardFee(user, { source: body.source || 'portal' });
    }
    case 'getLoadBoardFeeAcknowledgment': {
      const { hasLoadBoardFeeAcknowledgment } = await import('./loadBoardFeeAcknowledgment.js');
      return { acknowledged: hasLoadBoardFeeAcknowledgment(user) };
    }
    case 'seedFleetCoHiringPosts': {
      if (!user || !['owner', 'executive', 'fleet_manager'].includes(user.role)) {
        throw new Error('FleetCo leadership access required');
      }
      const { seedAndEmailFleetCoHiringPosts } = await import('./fleetcoHiringPosts.js');
      return seedAndEmailFleetCoHiringPosts({ to: body.to, reopen: body.reopen !== false });
    }
    default:
      throw new Error(`Unknown function: ${name}`);
  }
}

async function decodeVin({ vin }) {
  if (!vin || typeof vin !== 'string' || vin.trim().length < 11) {
    throw new Error('Valid VIN (11+ characters) is required');
  }
  const cleanVin = vin.trim().toUpperCase();
  const decodeRes = await fetch(
    `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVin/${cleanVin}?format=json`
  );
  const decodeData = await decodeRes.json();
  if (!decodeData?.Results?.length) {
    throw new Error('Could not decode VIN. No results from NHTSA.');
  }
  const results = decodeData.Results;
  const findValue = (name) => results.find((r) => r.Variable === name)?.Value || null;
  const specs = {
    make: findValue('Make'),
    model: findValue('Model'),
    year: findValue('Model Year') ? parseInt(findValue('Model Year'), 10) : null,
    body_class: findValue('Body Class'),
    fuel_type: findValue('Fuel Type - Primary'),
    manufacturer: findValue('Manufacturer Name'),
    vehicle_type: findValue('Vehicle Type'),
  };
  let recalls = [];
  try {
    const recallRes = await fetch(`https://api.nhtsa.gov/vehicles/${cleanVin}/recalls?format=json`);
    const recallData = await recallRes.json();
    if (recallData?.results?.length) {
      recalls = recallData.results.map((r) => ({
        nhtsa_campaign: r.NHTSACampaignNumber || '',
        component: r.Component || '',
        summary: r.Summary || '',
      }));
    }
  } catch {
    recalls = [];
  }
  return { vin: cleanVin, specs, recalls };
}

async function submitInquiry(body) {
  const { name, email, message } = body;
  if (!name || !email || !message) {
    throw new Error('Name, email, and message are required.');
  }
  const inquiry = createEntity('Inquiry', {
    ...body,
    status: 'new',
    lead_status: body.lead_status || 'interested',
    source: body.source || 'contact_form',
  });
  console.log('[inquiry received]', inquiry.id, email);

  let autopilot = { enrolled: false };
  try {
    const { onNewLead } = await import('./marketingAutopilot.js');
    autopilot = await onNewLead(inquiry);
  } catch (err) {
    console.error('[inquiry autopilot failed]', inquiry.id, err.message);
  }

  return {
    success: true,
    id: inquiry.id,
    autopilot_enrolled: !!autopilot.enrolled,
    emailSent: !!autopilot.enrolled,
  };
}

function upgradeUserRole(body, user) {
  if (!user) {
    const err = new Error('Unauthorized');
    err.status = 401;
    throw err;
  }
  if (!['owner', 'executive'].includes(user.role)) {
    const err = new Error('Only owner or executive can change roles');
    err.status = 403;
    throw err;
  }

  const { email, role, customer_id, employee_number } = body;
  if (!email || !role) throw new Error('Email and role are required');
  if (role === 'owner' && user.role !== 'owner') {
    const err = new Error('Only the owner can assign the owner role');
    err.status = 403;
    throw err;
  }

  const allowedRoles = new Set([
    'executive',
    'fleet_manager',
    'fleet_coordinator',
    'tech',
    ...CUSTOMER_TEAM_ROLES,
    CUSTOMER_LEGACY_ROLE,
  ]);
  if (user.role === 'owner') allowedRoles.add('owner');
  if (!allowedRoles.has(role)) {
    const err = new Error(`Invalid or forbidden role: ${role}`);
    err.status = 403;
    throw err;
  }

  const target = findUserByEmail(email);
  if (!target) throw new Error('User not found');
  if (isMasterOwnerEmail(target.email) || target.role === 'owner') {
    if (user.role !== 'owner' || !isMasterOwnerEmail(user.email)) {
      const err = new Error('Cannot modify the master owner account');
      err.status = 403;
      throw err;
    }
  }

  const updateData = { role };
  if (customer_id !== undefined) {
    if (!isFleetCoInternal(user.role) && user.role !== 'owner') {
      const err = new Error('Forbidden');
      err.status = 403;
      throw err;
    }
    updateData.customer_id = customer_id || null;
  }
  if (employee_number) updateData.employee_number = employee_number;
  assertNotDemotingMasterOwner(target, updateData);
  if (isMasterOwnerEmail(target.email)) {
    updateData.role = 'owner';
    updateData.customer_id = null;
    updateData.sidebar_modules = ownerSidebarModules();
    updateData.email = MASTER_OWNER_EMAIL;
  }
  updateUser(target.id, updateData);
  if (customer_id) {
    updateEntity('Customer', customer_id, { user_id: target.id });
  }
  return { success: true, email, role };
}

function provisionInternalPortalUser({ email, tempPassword, role, employeeNumber, fullName }, actingUser) {
  if (!canGrantEmployeeEmailAccess(actingUser.role)) {
    throw new Error('Only owner or SLT (Senior Leadership Team) can grant employee email and portal access');
  }
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error('A valid email address is required');
  }
  // Never provision portal access for an arbitrary external address via domain-email tooling.
  if (!isFleetCoDomainEmail(normalizedEmail)) {
    throw new Error(`Portal access from domain email tools must use @${FLEETCO_EMAIL_DOMAIN} addresses`);
  }
  const internalRoles = ['executive', 'fleet_manager', 'fleet_coordinator'];
  if (!internalRoles.includes(role)) {
    throw new Error('Portal role must be executive, fleet_manager, or fleet_coordinator');
  }

  const existing = getUserRowByEmail(normalizedEmail);
  if (existing) {
    // Refuse takeover: never reset password/role on an existing account from this path
    // (including master owner / executive / any staff login).
    if (isMasterOwnerEmail(existing.email) || existing.role === 'owner') {
      throw new Error('Cannot overwrite the master owner account');
    }
    throw new Error(
      `A portal account already exists for ${normalizedEmail}. Link the existing user instead of resetting credentials.`
    );
  }

  const hash = bcrypt.hashSync(tempPassword, 10);
  createUser({
    email: normalizedEmail,
    passwordHash: hash,
    role,
    customerId: null,
    employeeNumber,
    fullName,
  });

  createEntity('PendingAccount', {
    email: normalizedEmail,
    temp_password_hash: bcrypt.hashSync(tempPassword, 10),
    role,
    customer_id: null,
    activated: false,
    created_by: actingUser.full_name || actingUser.email,
    employee_number: employeeNumber || '',
  });

  return findUserByEmail(normalizedEmail);
}

async function createUserAccount(body, user) {
  if (!user) throw new Error('Unauthorized');
  const {
    email,
    tempPassword,
    role,
    customerId: bodyCustomerId,
    employeeNumber: bodyEmployeeNumber,
    fullName,
    sendWelcomeEmail,
    phone,
    license_number,
    license_state,
    license_expiry,
    status,
  } = body;
  if (!email || !tempPassword || !role) {
    throw new Error('Email, tempPassword, and role are required');
  }

  const internalRoles = ['executive', 'fleet_manager', 'fleet_coordinator'];
  const customerRoles = [...CUSTOMER_TEAM_ROLES, CUSTOMER_LEGACY_ROLE];
  const customerId = bodyCustomerId;

  let employeeNumber = bodyEmployeeNumber?.trim() || null;
  const effectiveCustomerIdPreview = internalRoles.includes(role)
    ? null
    : (customerId || user.customer_id || null);
  if (isDriverCapableUser({ role, customer_id: effectiveCustomerIdPreview }) && !employeeNumber) {
    employeeNumber = generateNextDriverNumber();
  } else if (employeeNumber && isDriverNumberTaken(employeeNumber)) {
    throw new Error(`Driver number ${employeeNumber} is already assigned`);
  }

  let normalizedEmail = email.trim().toLowerCase();

  if (internalRoles.includes(role)) {
    if (!canCreateFleetCoEmployees(user.role)) {
      throw new Error('Only the owner (JaRell Slack) can create FleetCo employee accounts');
    }
    if (customerId) throw new Error('FleetCo employees are not linked to a customer account');
    // Any email is allowed — company mailboxes are managed in Google separately.
    if (!normalizedEmail.includes('@')) {
      throw new Error('A valid email address is required');
    }
  } else if (customerRoles.includes(role)) {
    if (canManageCustomerTeam(user.role)) {
      if (!user.customer_id) throw new Error('Your account is not linked to a customer organization');
      if (customerId && customerId !== user.customer_id) {
        throw new Error('You can only add team members to your own organization');
      }
      if (!canAssignCustomerRole(user.role, role)) {
        throw new Error(`You cannot assign the ${role} role`);
      }
    } else if (canProvisionCustomers(user.role) || user.role === 'owner') {
      if (!customerId) throw new Error('customerId is required when creating customer portal users');
    } else {
      throw new Error('You do not have permission to create this account type');
    }
  } else if (role === 'owner') {
    throw new Error('Owner accounts cannot be created through this form');
  } else {
    throw new Error(`Invalid role: ${role}`);
  }

  const effectiveCustomerId = internalRoles.includes(role)
    ? null
    : (customerId || user.customer_id || null);

  let existing = getUserRowByEmail(normalizedEmail);
  const sidebarModules = body.sidebar_modules || defaultSidebarModulesForRole(role);
  const profileFields = {
    ...(phone ? { phone } : {}),
    ...(license_number ? { license_number } : {}),
    ...(license_state ? { license_state } : {}),
    ...(license_expiry ? { license_expiry } : {}),
    ...(status ? { status } : {}),
  };
  if (!existing) {
    const hash = bcrypt.hashSync(tempPassword, 10);
    createUser({
      email: normalizedEmail,
      passwordHash: hash,
      role,
      customerId: effectiveCustomerId,
      employeeNumber,
      fullName,
      sidebarModules,
      ...profileFields,
    });
  } else {
    // Never take over privileged / other-tenant accounts via email match.
    if (existing.role === 'owner' || existing.role === 'executive') {
      throw new Error('An account with this email already exists');
    }
    if (isFleetCoInternal(existing.role) && !canCreateFleetCoEmployees(user.role)) {
      throw new Error('An account with this email already exists');
    }
    if (
      existing.customer_id
      && effectiveCustomerId
      && existing.customer_id !== effectiveCustomerId
    ) {
      throw new Error('An account with this email already exists for another organization');
    }
    if (
      canManageCustomerTeam(user.role)
      && !isFleetCoInternal(user.role)
      && user.role !== 'owner'
    ) {
      if (!existing.customer_id || existing.customer_id !== user.customer_id) {
        throw new Error('An account with this email already exists');
      }
      if (!canAssignCustomerRole(user.role, role) || !customerRoles.includes(role)) {
        throw new Error(`You cannot assign the ${role} role`);
      }
    }
    if (employeeNumber && isDriverNumberTaken(employeeNumber, existing.id)) {
      throw new Error(`Driver number ${employeeNumber} is already assigned`);
    }
    updateUser(existing.id, {
      role,
      customer_id: effectiveCustomerId,
      employee_number: employeeNumber,
      password_hash: bcrypt.hashSync(tempPassword, 10),
      sidebar_modules: sidebarModules,
      ...(fullName ? { full_name: fullName } : {}),
      ...profileFields,
    });
  }

  const portalUser = findUserByEmail(normalizedEmail);
  if (portalUser && customerRoles.includes(role) && effectiveCustomerId) {
    ensureDriverNumber(portalUser.id);
  }

  // Replace any prior pending row so temp password stays current
  for (const old of filterEntities('PendingAccount', { email: normalizedEmail })) {
    deleteEntity('PendingAccount', old.id);
  }

  createEntity('PendingAccount', {
    email: normalizedEmail,
    temp_password_hash: bcrypt.hashSync(tempPassword, 10),
    role,
    customer_id: effectiveCustomerId,
    user_id: portalUser?.id || null,
    activated: false,
    created_by: user.full_name || user.email,
    employee_number: employeeNumber || '',
  });

  console.log(`[account created] ${normalizedEmail} role=${role}`);

  let welcomeEmail = null;
  const shouldSendWelcome =
    sendWelcomeEmail !== false &&
    customerRoles.includes(role) &&
    effectiveCustomerId;
  if (shouldSendWelcome) {
    const customer = getEntity('Customer', effectiveCustomerId);
    if (customer) {
      welcomeEmail = await sendWelcomeSignupEmail({
        to: normalizedEmail,
        companyName: customer.company_name,
        contactName: fullName || customer.contact_name,
        setPasswordUrl: issueSetPasswordUrl(normalizedEmail),
        notificationPrefs: getCustomerNotificationPrefs(customer),
      });
    }
  }

  let emailNote = '';
  if (welcomeEmail?.success) {
    emailNote = ' Welcome email sent with a set-password link.';
  } else if (welcomeEmail?.skipped) {
    emailNote = ' (Welcome email skipped — RESEND_API_KEY not configured on server.)';
  } else if (welcomeEmail?.error) {
    emailNote = ` (Welcome email failed: ${welcomeEmail.error}${welcomeEmail.hint ? ` — ${welcomeEmail.hint}` : ''})`;
  }

  return {
    success: true,
    email: normalizedEmail,
    user_id: portalUser?.id,
    employee_number: portalUser?.employee_number || employeeNumber || null,
    welcomeEmail,
    message: `${normalizedEmail} account created. They set their password via the secure email link (password is never emailed).${emailNote}`,
  };
}

function createDomainEmail(body, user) {
  if (!user || !canManageDomainEmails(user.role)) {
    throw new Error('Only owner or SLT (Senior Leadership Team) can create @fleetcomanagement.org company emails');
  }

  const {
    localPart,
    email: rawEmail,
    displayName,
    mailboxType = 'employee',
    createPortalAccess = true,
    portalRole = 'fleet_coordinator',
    tempPassword,
    employeeNumber,
    notes,
    linkExistingUserId,
  } = body;

  const email = normalizeFleetCoEmail(rawEmail || localPart);
  if (!email) {
    throw new Error('Enter a valid email name (e.g. jane.doe)');
  }

  const existingUser = getUserRowByEmail(email);
  const existingMailbox = filterEntities('DomainEmail', { email }, null, 1)[0];
  if (existingMailbox) {
    throw new Error(`${email} already exists in the company email directory`);
  }

  const linkedExisting = linkExistingUserId ? findUserById(linkExistingUserId) : null;
  if (linkExistingUserId && !linkedExisting) {
    throw new Error('Linked portal user not found');
  }

  const local_part = email.split('@')[0];
  const ts = nowIso();
  let linkedUserId = existingUser?.id || linkedExisting?.id || null;
  let portalMessage = '';

  if (createPortalAccess && !linkedExisting) {
    if (!tempPassword) throw new Error('Temp password is required when creating portal access');
    const internalRoles = ['executive', 'fleet_manager', 'fleet_coordinator'];
    if (!internalRoles.includes(portalRole)) {
      throw new Error('Portal role must be executive, fleet_manager, or fleet_coordinator');
    }
    if (existingUser) {
      throw new Error(
        `Portal account already exists for ${email}. Pass linkExistingUserId to attach the mailbox, or leave createPortalAccess false.`
      );
    }
    // Always provision with the normalized company domain email — never a raw caller-supplied address.
    provisionInternalPortalUser(
      {
        email,
        tempPassword,
        role: portalRole,
        employeeNumber,
        fullName: displayName || local_part.replace(/[._]/g, ' '),
      },
      user
    );
    linkedUserId = findUserByEmail(email)?.id || linkedUserId;
    portalMessage = ` Portal login created (${portalRole}).`;
  } else if (linkedExisting) {
    if (isMasterOwnerEmail(linkedExisting.email) || linkedExisting.role === 'owner') {
      throw new Error('Cannot rebind the master owner account to a new domain mailbox');
    }
    updateUser(linkedExisting.id, { email });
    linkedUserId = linkedExisting.id;
    portalMessage = ` Linked to existing portal account (login email updated to ${email}).`;
  } else if (existingUser) {
    linkedUserId = existingUser.id;
  }

  const mailbox = createEntity('DomainEmail', {
    email,
    local_part,
    display_name: displayName || local_part.replace(/[._-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    mailbox_type: mailboxType,
    status: 'active',
    linked_user_id: linkedUserId,
    portal_role: createPortalAccess ? portalRole : (linkedExisting?.role || ''),
    has_portal_access: !!createPortalAccess || !!linkedExisting,
    created_by: user.email,
    notes: notes || '',
    provisioned_at: ts,
  });

  console.log(`[domain email] ${email} created by ${user.email}`);
  console.log(`[email] Welcome ${email} — mailbox registered. Set up IONOS mailbox to receive mail at this address.`);

  return {
    success: true,
    mailbox,
    email,
    message: `Company email ${email} created.${portalMessage} Configure the mailbox in IONOS Email & Office to receive mail.`,
  };
}

async function provisionCustomer(body, user) {
  if (!user || !canProvisionCustomers(user.role)) {
    throw new Error('Only FleetCo owner, executive, or fleet managers can add customers');
  }

  const {
    customer: customerData,
    subscription_plan,
    subscription_term,
    payment_collected,
    tempPassword,
    createLogin,
  } = body;

  if (!customerData?.company_name || !customerData?.email) {
    throw new Error('Company name and contact email are required');
  }
  if (!payment_collected) {
    throw new Error('Payment must be collected before activating a customer account');
  }
  if (!SUBSCRIPTION_PLANS[subscription_plan] && subscription_plan !== DEFAULT_SUBSCRIPTION_PLAN) {
    throw new Error('Valid subscription plan required (Per Unit)');
  }
  if (!['monthly', 'yearly'].includes(subscription_term)) {
    throw new Error('Subscription term must be monthly or yearly');
  }

  const units = unitCountFromCustomer(customerData);
  const amount = subscriptionAmount(subscription_plan || DEFAULT_SUBSCRIPTION_PLAN, subscription_term, units);
  const ts = nowIso();
  const nextDue = computeNextDueDate(ts, subscription_term);
  const notificationPrefs = normalizeNotificationPrefs(body.notification_prefs);

  const customer = createEntity('Customer', stampCustomerNumber({
    ...customerData,
    status: 'active',
    subscription_plan: subscription_plan || DEFAULT_SUBSCRIPTION_PLAN,
    subscription_term,
    subscription_amount: amount,
    payment_collected_at: ts,
    last_payment_at: ts,
    next_payment_due_at: nextDue,
    subscription_status: 'active',
    payment_status: 'current',
    system_paused: false,
    provisioned_by: user.email,
    notification_prefs: notificationPrefs,
    driver_dual_camera_enabled: true,
    driver_safety_ai_enabled: true,
  }));

  createEntity('Subscription', {
    customer_id: customer.id,
    plan: subscription_plan,
    term: subscription_term,
    amount,
    status: 'active',
    started_at: ts,
    collected_by: user.email,
  });

  let loginMessage = '';
  let welcomeEmail = null;
  if (createLogin && tempPassword) {
    await createUserAccount(
      {
        email: customerData.email,
        tempPassword,
        role: 'customer_owner',
        customerId: customer.id,
        fullName: customerData.contact_name || customerData.company_name,
        sendWelcomeEmail: false,
      },
      user
    );
    const portalEmail = customerData.email.trim().toLowerCase();
    updateEntity('Customer', customer.id, {
      user_id: findUserByEmail(portalEmail)?.id,
      has_portal_login: true,
      portal_login_email: portalEmail,
    });
    loginMessage = ` Portal login created for ${portalEmail}.`;

    welcomeEmail = await sendWelcomeSignupEmail({
      to: portalEmail,
      companyName: customerData.company_name,
      contactName: customerData.contact_name,
      setPasswordUrl: issueSetPasswordUrl(portalEmail),
      notificationPrefs,
    });
    if (welcomeEmail.success) {
      loginMessage += ' Set-password email sent.';
    } else if (welcomeEmail.skipped) {
      loginMessage += ' (Welcome email skipped — RESEND_API_KEY not configured on server.)';
    } else if (welcomeEmail.error) {
      loginMessage += ` (Welcome email failed: ${welcomeEmail.error}${welcomeEmail.hint ? ` — ${welcomeEmail.hint}` : ''})`;
    }
  }

  return {
    success: true,
    customer,
    subscription: { plan: subscription_plan, term: subscription_term, amount },
    welcomeEmail,
    message: `Customer ${customerData.company_name} activated.${loginMessage}`,
  };
}

async function sendCustomerTestLogin(body, user) {
  if (!user || !canProvisionCustomers(user.role)) {
    throw new Error('Only FleetCo owner, executive, or fleet managers can send customer test logins');
  }

  const { customerId, tempPassword: providedPassword, cc, bcc } = body;
  if (!customerId) throw new Error('customerId is required');

  const customer = getEntity('Customer', customerId);
  if (!customer) throw new Error('Customer not found');
  if (!customer.email) throw new Error('Customer has no email on file');

  const tempPassword = providedPassword || generateSecureTempPassword();
  const email = customer.email.trim().toLowerCase();

  await createUserAccount(
    {
      email,
      tempPassword,
      role: 'customer_owner',
      customerId: customer.id,
      fullName: customer.contact_name || customer.company_name,
      sendWelcomeEmail: false,
    },
    user
  );

  updateEntity('Customer', customer.id, {
    user_id: findUserByEmail(email)?.id,
    has_portal_login: true,
    portal_login_email: email,
    status: customer.status === 'inactive' ? 'prospect' : customer.status,
  });

  const loginUrl = process.env.PUBLIC_APP_URL || 'https://fleetcomanagement.org/login';
  // Never persist plaintext passwords in Messages — only email / one-time staff response.
  const message = createEntity('Message', {
    conversation_id: `customer_${customer.id}`,
    sender_id: user.id,
    sender_name: user.full_name || user.email,
    sender_role: user.role,
    customer_id: customer.id,
    text: [
      'FleetCo portal access was reset.',
      `Company: ${customer.company_name}`,
      `Portal: ${loginUrl}`,
      `Email: ${email}`,
      'A temporary password was sent by email (not stored in this thread).',
    ].join('\n'),
  });

  console.log(`[test login] ${email} for ${customer.company_name} by ${user.email}`);

  const notificationPrefs = getCustomerNotificationPrefs(customer);
  const welcomeEmail = await sendWelcomeSignupEmail({
    to: email,
    cc,
    bcc,
    companyName: customer.company_name,
    contactName: customer.contact_name,
    setPasswordUrl: issueSetPasswordUrl(email),
    notificationPrefs,
  });

  let emailNote = '';
  if (welcomeEmail.success) {
    emailNote = ' Set-password email sent to the customer.';
  } else if (welcomeEmail.skipped) {
    emailNote = ' (Welcome email skipped — RESEND_API_KEY not configured on server.)';
  } else if (welcomeEmail.error) {
    emailNote = ` (Welcome email failed: ${welcomeEmail.error}${welcomeEmail.hint ? ` — ${welcomeEmail.hint}` : ''})`;
  }

  return {
    success: true,
    email,
    loginUrl,
    messageId: message.id,
    welcomeEmail,
    message: `Test login ready for ${customer.contact_name || customer.company_name}. Set-password link delivered by email (password never emailed).${emailNote}`,
  };
}

async function sendCustomerWelcomeEmail(body, user) {
  if (!user || !canProvisionCustomers(user.role)) {
    throw new Error('Only FleetCo owner, executive, or fleet managers can send customer welcome emails');
  }

  const { customerId, email: emailInput, tempPassword: providedPassword, cc, bcc, resetPassword } = body;
  let customer = customerId ? getEntity('Customer', customerId) : null;
  if (!customer && emailInput) {
    customer = filterEntities('Customer', { email: emailInput.trim().toLowerCase() }, null, 1)[0];
  }
  if (!customer) throw new Error('Customer not found');
  if (!customer.email) throw new Error('Customer has no email on file');

  const portalEmail = customer.email.trim().toLowerCase();
  // Plaintext temps are never persisted or emailed — mint a strong hash-only password, then send a set-password link.
  let tempPassword = providedPassword;
  if (!tempPassword || resetPassword || !findUserByEmail(portalEmail)) {
    tempPassword = providedPassword || generateSecureTempPassword();
    await createUserAccount(
      {
        email: portalEmail,
        tempPassword,
        role: 'customer_owner',
        customerId: customer.id,
        fullName: customer.contact_name || customer.company_name,
        sendWelcomeEmail: false,
      },
      user
    );
  }

  updateEntity('Customer', customer.id, {
    user_id: findUserByEmail(portalEmail)?.id,
    has_portal_login: true,
    portal_login_email: portalEmail,
  });

  const notificationPrefs = getCustomerNotificationPrefs(customer);
  const welcomeEmail = await sendWelcomeSignupEmail({
    to: portalEmail,
    cc,
    bcc,
    companyName: customer.company_name,
    contactName: customer.contact_name,
    setPasswordUrl: issueSetPasswordUrl(portalEmail),
    notificationPrefs,
  });

  let message = `Welcome email processed for ${customer.company_name}.`;
  if (welcomeEmail.success) {
    message = `Welcome email sent to ${portalEmail} with a set-password link (password never emailed).`;
  } else if (welcomeEmail.skipped) {
    message += ' (Email skipped — RESEND_API_KEY not configured on server.)';
  } else if (welcomeEmail.error) {
    message += ` (Email failed: ${welcomeEmail.error}${welcomeEmail.hint ? ` — ${welcomeEmail.hint}` : ''})`;
  }

  return {
    success: true,
    email: portalEmail,
    welcomeEmail,
    message,
  };
}

function getCustomerNotificationPrefsForUser(user) {
  if (!user?.customer_id) {
    throw new Error('Only customer portal users can view notification preferences');
  }
  const customer = getEntity('Customer', user.customer_id);
  if (!customer) throw new Error('Customer organization not found');
  return { success: true, notification_prefs: getCustomerNotificationPrefs(customer) };
}

function updateCustomerNotificationPrefs(body, user) {
  if (!user?.customer_id) {
    throw new Error('Only customer portal users can update notification preferences');
  }
  const customer = getEntity('Customer', user.customer_id);
  if (!customer) throw new Error('Customer organization not found');

  const prefs = normalizeNotificationPrefs({
    ...getCustomerNotificationPrefs(customer),
    ...(body.prefs || {}),
  });
  updateEntity('Customer', customer.id, { notification_prefs: prefs });
  return { success: true, notification_prefs: prefs };
}

async function sendNotification(body, user) {
  if (!user || !['owner', 'executive', 'fleet_manager', 'fleet_coordinator'].includes(user.role)) {
    throw new Error('Sign-in as FleetCo staff is required to send notifications');
  }
  const { type, entityId } = body;
  const prefKey = NOTIFICATION_TYPE_TO_PREF[type];
  const { sendEmail } = await import('./email.js');

  if (type === 'load_assigned') {
    const load = getEntity('Load', entityId);
    if (!load) throw new Error('Load not found');

    let recipientEmail = null;
    let recipientName = '';
    let customer = load.customer_id ? getEntity('Customer', load.customer_id) : null;

    if (load.assigned_driver_id) {
      const driver = findUserById(load.assigned_driver_id);
      if (driver?.email) {
        recipientEmail = driver.email;
        recipientName = driver.full_name || driver.email;
        if (!customer && driver.customer_id) {
          customer = getEntity('Customer', driver.customer_id);
        }
      }
    }
    if (!recipientEmail && customer?.email) {
      recipientEmail = customer.email;
      recipientName = customer.contact_name || customer.company_name;
    }
    if (!recipientEmail) {
      return { success: true, skipped: true, reason: 'No recipient email found for this load' };
    }
    if (customer && prefKey && !shouldSendCustomerNotification(customer, prefKey)) {
      return { success: true, skipped: true, reason: 'Customer opted out of load update emails' };
    }

    const route = `${load.origin_city || '?'}, ${load.origin_state || ''} → ${load.destination_city || '?'}, ${load.destination_state || ''}`.trim();
    const subject = `Load ${load.load_number} — assignment update`;
    const appUrl = process.env.PUBLIC_APP_URL || 'https://fleetcomanagement.org';
    const bolLine = load.bol_file_url
      ? `Bill of Lading: ${appUrl}${load.bol_file_url} (also available on the Load Board)`
      : null;
    const text = [
      `Hi ${recipientName || 'there'},`,
      '',
      `Load ${load.load_number} has been updated.`,
      `Route: ${route}`,
      `Status: ${load.status || 'updated'}`,
      bolLine,
      '',
      `View in portal: ${appUrl}/portal/loads`,
    ].filter(Boolean).join('\n');
    const html = `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:640px"><p>${text.replace(/\n/g, '<br/>')}</p></div>`;
    return sendEmail({ to: recipientEmail, subject, html, text });
  }

  if (type === 'invoice_sent') {
    const invoice = getEntity('Invoice', entityId);
    if (!invoice) throw new Error('Invoice not found');
    const customer = invoice.customer_id ? getEntity('Customer', invoice.customer_id) : null;
    if (!customer?.email) {
      return { success: true, skipped: true, reason: 'Customer has no email on file' };
    }
    if (prefKey && !shouldSendCustomerNotification(customer, prefKey)) {
      return { success: true, skipped: true, reason: 'Customer opted out of invoice notices' };
    }

    const amount = invoice.amount != null ? `$${Number(invoice.amount).toLocaleString()}` : '—';
    const subject = `Invoice ${invoice.invoice_number} from FleetCo Management`;
    const text = [
      `Hi ${customer.contact_name || customer.company_name},`,
      '',
      `Invoice ${invoice.invoice_number} is ready.`,
      `Amount: ${amount}`,
      invoice.description ? `Description: ${invoice.description}` : '',
      invoice.due_date ? `Due date: ${invoice.due_date}` : '',
      '',
      `View in portal: ${process.env.PUBLIC_APP_URL || 'https://fleetcomanagement.org'}/portal/invoices`,
    ].filter(Boolean).join('\n');
    const html = `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:640px"><p>${text.replace(/\n/g, '<br/>')}</p></div>`;
    return sendEmail({ to: customer.email, subject, html, text });
  }

  console.log('[notification]', body);
  return { success: true };
}

function getEmailConfig(user) {
  if (!user || !['owner', 'executive'].includes(user.role)) {
    throw new Error('Only owner or executive can view email configuration');
  }
  return { success: true, ...getEmailConfigStatus() };
}

async function testEmailConfig(body, user) {
  if (!user || !['owner', 'executive'].includes(user.role)) {
    throw new Error('Only owner or executive can send test emails');
  }
  const to = body.to || user.email;
  if (!to) throw new Error('Recipient email required');

  const result = await sendEmailDirect({
    to,
    subject: 'FleetCo Management — email test',
    html: '<p>This is a test email from FleetCo Management. If you received it, your Resend API key and sender address are configured correctly.</p>',
    text: 'This is a test email from FleetCo Management. If you received it, your Resend API key and sender address are configured correctly.',
  });

  return {
    ...result,
    config: getEmailConfigStatus(),
    to,
  };
}

function customersForUser(user) {
  const all = listEntities('Customer');
  if (!user) return [];
  if (['owner', 'executive'].includes(user.role)) return all;
  if (user.role === 'fleet_manager') {
    return all.filter((c) => c.assigned_manager_id === user.id);
  }
  if (user.role === 'fleet_coordinator') {
    return all.filter((c) => c.assigned_coordinator_id === user.id);
  }
  if (user.customer_id) {
    return all.filter((c) => c.id === user.customer_id);
  }
  return [];
}

function buildAlertRow(customer) {
  if (isBrokerAccount(customer)) return null;
  const billing = getBillingSnapshot(customer);
  if (!billing || billing.status === 'current') return null;
  return {
    customerId: customer.id,
    companyName: customer.company_name,
    contactName: customer.contact_name,
    email: customer.email,
    status: billing.status,
    daysUntilDue: billing.daysUntilDue,
    dueAt: billing.dueAt,
    amount: billing.amount,
    term: billing.term,
    plan: billing.plan,
    systemPaused: billing.isPaused,
    countdown: formatCountdown(billing.daysUntilDue),
    canPause: billing.canPause,
  };
}

function syncPaymentReminders(customers, actingUser) {
  const today = new Date().toISOString().slice(0, 10);
  const created = [];

  for (const customer of customers) {
    const billing = getBillingSnapshot(customer);
    if (!billing?.dueAt) continue;

    const type = reminderTypeForDays(billing.daysUntilDue);
    if (!type && !billing.isPaused) continue;

    const reminderKey = `${customer.id}_${type || 'paused'}_${today}`;
    const existing = filterEntities('PaymentReminder', { reminder_key: reminderKey }, null, 1)[0];
    if (existing) continue;

    const message = billing.isPaused
      ? `${customer.company_name} portal is paused — subscription payment required.`
      : `${customer.company_name}: ${formatCountdown(billing.daysUntilDue)} ($${billing.amount?.toLocaleString() || '—'}/${billing.term === 'yearly' ? 'yr' : 'mo'}).`;

    const targets = listUsers().filter((u) => {
      if (['owner', 'executive'].includes(u.role)) return true;
      if (u.role === 'fleet_manager' && customer.assigned_manager_id === u.id) return true;
      if (u.role === 'fleet_coordinator' && customer.assigned_coordinator_id === u.id) return true;
      if (u.customer_id === customer.id) return true;
      return false;
    });

    for (const target of targets) {
      created.push(createEntity('PaymentReminder', {
        reminder_key: reminderKey,
        customer_id: customer.id,
        recipient_user_id: target.id,
        recipient_email: target.email,
        type: billing.isPaused ? 'system_paused' : type,
        message,
        due_at: billing.dueAt,
        days_remaining: billing.daysUntilDue,
        read: false,
        created_by: actingUser?.email || 'system',
      }));
    }
  }

  return created;
}

function getBillingAlerts(body, user) {
  if (!user) throw new Error('Unauthorized');

  const customers = customersForUser(user);
  const alertCustomers = customers.filter((c) => {
    const b = getBillingSnapshot(c);
    return b && (b.status !== 'current' || b.isPaused);
  });

  syncPaymentReminders(alertCustomers.length ? alertCustomers : customers, user);

  const alerts = customers.map(buildAlertRow).filter(Boolean);

  let userBilling = null;
  if (user.customer_id) {
    const customer = getEntity('Customer', user.customer_id);
    userBilling = customer ? { ...getBillingSnapshot(customer), companyName: customer.company_name } : null;
  }

  const reminders = filterEntities('PaymentReminder', { recipient_user_id: user.id, read: false });

  return {
    success: true,
    alerts,
    userBilling,
    reminders: reminders.slice(0, 20),
    unreadCount: reminders.length,
    summary: {
      overdue: alerts.filter((a) => a.status === 'overdue').length,
      dueSoon: alerts.filter((a) => a.status === 'due_soon').length,
      paused: alerts.filter((a) => a.status === 'paused').length,
    },
  };
}

function recordCustomerPayment(body, user) {
  if (!user || !canProvisionCustomers(user.role)) {
    throw new Error('Only FleetCo owner, executive, or fleet managers can record customer payments');
  }

  const { customerId } = body;
  if (!customerId) throw new Error('customerId is required');

  const customer = getEntity('Customer', customerId);
  if (!customer) throw new Error('Customer not found');

  const ts = nowIso();
  const term = customer.subscription_term || 'monthly';
  const nextDue = computeNextDueDate(ts, term);

  updateEntity('Customer', customerId, {
    last_payment_at: ts,
    payment_collected_at: ts,
    next_payment_due_at: nextDue,
    subscription_status: 'active',
    payment_status: 'current',
    system_paused: false,
    paused_at: '',
    paused_by: '',
    pause_reason: '',
  });

  createEntity('Subscription', {
    customer_id: customerId,
    plan: customer.subscription_plan,
    term,
    amount: customer.subscription_amount,
    status: 'active',
    started_at: ts,
    collected_by: user.email,
    type: 'renewal',
  });

  const message = createEntity('Message', {
    conversation_id: `customer_${customerId}`,
    sender_id: user.id,
    sender_name: user.full_name || user.email,
    sender_role: user.role,
    customer_id: customerId,
    text: `Payment received — thank you! Your subscription is active through ${new Date(nextDue).toLocaleDateString()}.`,
  });

  return {
    success: true,
    next_payment_due_at: nextDue,
    message: `Payment recorded for ${customer.company_name}. Next due ${new Date(nextDue).toLocaleDateString()}.`,
    customerMessageId: message.id,
  };
}

function setCustomerPause(body, user) {
  if (!user || !canProvisionCustomers(user.role)) {
    throw new Error('Only FleetCo owner, executive, or fleet managers can pause customer access');
  }

  const { customerId, paused, reason } = body;
  if (!customerId) throw new Error('customerId is required');

  const customer = getEntity('Customer', customerId);
  if (!customer) throw new Error('Customer not found');

  const billing = getBillingSnapshot(customer);
  const shouldPause = paused !== false;

  if (shouldPause && !billing?.canPause && !['owner', 'executive'].includes(user.role)) {
    throw new Error('Customer payment must be due or overdue before pausing portal access');
  }

  const ts = nowIso();
  updateEntity('Customer', customerId, {
    system_paused: shouldPause,
    paused_at: shouldPause ? ts : '',
    paused_by: shouldPause ? user.email : '',
    pause_reason: shouldPause ? (reason || 'Unpaid subscription') : '',
    payment_status: shouldPause ? 'paused' : (billing?.isOverdue ? 'overdue' : 'current'),
  });

  const note = shouldPause
    ? `Portal access paused — ${reason || 'subscription payment overdue'}. Contact FleetCo to restore access.`
    : 'Portal access restored — thank you for your payment.';

  createEntity('Message', {
    conversation_id: `customer_${customerId}`,
    sender_id: user.id,
    sender_name: user.full_name || user.email,
    sender_role: user.role,
    customer_id: customerId,
    text: note,
  });

  syncPaymentReminders([getEntity('Customer', customerId)], user);

  return {
    success: true,
    paused: shouldPause,
    message: shouldPause
      ? `${customer.company_name} portal paused until payment is received.`
      : `${customer.company_name} portal access restored.`,
  };
}

const DASHCAM_MODES = ['view_ahead', 'cabin', 'broll', 'dual_monitoring', 'live_stream'];
const DASHCAM_INTERVALS = [1, 2, 3, 5, 10, 15];
const LIVE_STREAM_INTERVAL = 1;

function assertDriver(user) {
  if (!user) throw new Error('Unauthorized');
  if (!isDriverCapableUser(user)) throw new Error('Dashcam recording is for driver accounts only');
}

function startDashcamSession(_body, user) {
  assertDriver(user);
  throw new Error('Photo dashcam is disabled — use Start Live Dashcam (live WebRTC video only).');
}

function captureDashcamFrame(_body, user) {
  assertDriver(user);
  throw new Error('Photo dashcam is disabled — use live dashcam streaming only.');
}

function stopDashcamSession(_body, user) {
  assertDriver(user);
  throw new Error('Photo dashcam is disabled — use live dashcam streaming only.');
}

function simulateDrivers(body, user) {
  if (!user || !['owner', 'executive'].includes(user.role)) {
    throw new Error('Only owner or executive can run driver simulation');
  }
  const action = body.action || 'step';
  if (action === 'reset') {
    const existing = listEntities('DriverLocation', '-timestamp', 500);
    for (const loc of existing.filter((l) => l.user_id?.startsWith('sim_driver_'))) {
      deleteEntity('DriverLocation', loc.id);
    }
    const now = nowIso();
    const created = [];
    for (const route of SIM_ROUTES) {
      const start = route.steps[0];
      created.push(createEntity('DriverLocation', {
        user_id: route.id,
        user_name: route.userName,
        lat: start.lat + (Math.random() - 0.5) * 0.02,
        lng: start.lng + (Math.random() - 0.5) * 0.02,
        speed: 25 + Math.random() * 10,
        heading: Math.floor(Math.random() * 360),
        timestamp: now,
        clock_entry_id: 'simulation',
      }));
    }
    return { action: 'reset', drivers: SIM_ROUTES.length, created };
  }

  if (action === 'step') {
    const simIds = SIM_ROUTES.map((r) => r.id);
    const recent = listEntities('DriverLocation', '-timestamp', 100);
    const lastPositions = {};
    for (const loc of recent) {
      if (simIds.includes(loc.user_id) && !lastPositions[loc.user_id]) {
        lastPositions[loc.user_id] = loc;
      }
    }
    const now = nowIso();
    const updates = [];
    for (const route of SIM_ROUTES) {
      const last = lastPositions[route.id];
      if (!last) continue;
      let closestIdx = 0;
      let closestDist = Infinity;
      for (let i = 0; i < route.steps.length; i++) {
        const d = Math.sqrt(
          (last.lat - route.steps[i].lat) ** 2 + (last.lng - route.steps[i].lng) ** 2
        );
        if (d < closestDist) { closestDist = d; closestIdx = i; }
      }
      const nextIdx = (closestIdx + 1) % route.steps.length;
      const target = route.steps[nextIdx];
      let newLat, newLng;
      if (closestDist < 0.3) {
        newLat = target.lat + (Math.random() - 0.5) * 0.02;
        newLng = target.lng + (Math.random() - 0.5) * 0.02;
      } else {
        const progress = 0.15 + Math.random() * 0.25;
        newLat = last.lat + (target.lat - last.lat) * progress + (Math.random() - 0.5) * 0.03;
        newLng = last.lng + (target.lng - last.lng) * progress + (Math.random() - 0.5) * 0.03;
      }
      const heading = Math.atan2(target.lng - last.lng, target.lat - last.lat) * (180 / Math.PI);
      createEntity('DriverLocation', {
        user_id: route.id,
        user_name: route.userName,
        lat: newLat,
        lng: newLng,
        speed: 22 + Math.random() * 15,
        heading: heading >= 0 ? heading : heading + 360,
        timestamp: now,
        clock_entry_id: 'simulation',
      });
      updates.push({ driver: route.userName, lat: newLat.toFixed(4), lng: newLng.toFixed(4) });
    }
    return { action: 'step', count: SIM_ROUTES.length, updates };
  }
  throw new Error('Unknown action');
}

async function reverseGeocodeLocation(body) {
  const { reverseGeocode } = await import('./geocoding.js');
  const geo = await reverseGeocode(body?.lat, body?.lng);
  if (!geo) {
    const err = new Error('Could not resolve address for those coordinates');
    err.status = 404;
    throw err;
  }
  return geo;
}

async function ensureMapCatalog(user) {
  if (!user) {
    const err = new Error('Unauthorized');
    err.status = 401;
    throw err;
  }
  const mod = await import('./fuelStationCatalog.js');
  return {
    success: true,
    fuel: mod.ensureUsaFuelStations(),
    scales: mod.ensureUsaWeighScales(),
  };
}

async function refreshFuelPricesCatalog() {
  const mod = await import('./fuelStationCatalog.js');
  const fuel = mod.ensureUsaFuelStations();
  const prices = mod.refreshCatalogFuelPrices();
  return {
    success: true,
    message: `Fuel catalog ready (${fuel.total} stations). Updated ${prices.refreshed} prices.`,
    fuel,
    prices,
  };
}

async function predictFuelPrices() {
  const mod = await import('./fuelStationCatalog.js');
  mod.ensureUsaFuelStations();

  const stations = listEntities('FuelStation').filter(
    (s) => s.status === 'active' && s.station_type !== 'ev_charging',
  );
  const dieselPrices = stations.filter((s) => s.diesel_price).map((s) => Number(s.diesel_price));
  const gasPrices = stations.filter((s) => s.gasoline_price).map((s) => Number(s.gasoline_price));
  const avgDiesel = dieselPrices.length
    ? dieselPrices.reduce((a, b) => a + b, 0) / dieselPrices.length
    : 3.85;
  const avgGas = gasPrices.length
    ? gasPrices.reduce((a, b) => a + b, 0) / gasPrices.length
    : 3.45;

  // Deterministic seasonal drift (no Math.random) so predictions always render
  const dayOfYear = Math.floor(
    (Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())
      - Date.UTC(new Date().getFullYear(), 0, 0)) / 86400000,
  );
  const weeklyWave = Math.sin((dayOfYear / 7) * Math.PI) * 0.04;

  const predictions = [];
  const now = new Date();
  for (let i = 0; i < 14; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    const drift = weeklyWave + (i / 14) * 0.03 * Math.sin((dayOfYear + i) / 3);
    predictions.push({
      date: d.toISOString().split('T')[0],
      diesel_price: parseFloat((avgDiesel + drift).toFixed(3)),
      gasoline_price: parseFloat((avgGas + drift * 0.85).toFixed(3)),
      trend: drift > 0.01 ? 'up' : drift < -0.01 ? 'down' : 'stable',
      note: stations.length
        ? `Based on ${stations.length} mapped station prices`
        : 'Baseline forecast — add stations for local accuracy',
    });
  }
  return {
    generated_at: now.toISOString(),
    current_avg_diesel: parseFloat(avgDiesel.toFixed(3)),
    current_avg_gas: parseFloat(avgGas.toFixed(3)),
    station_count: stations.length,
    predictions,
  };
}

async function createCheckout(body, user) {
  const { createCheckoutWithFallback } = await import('./stripeBilling.js');
  return createCheckoutWithFallback(body, user);
}

export function invokeLLM({ prompt }) {
  // Legacy stub — use server/aiAgent.js simpleLLM via /api/integrations/llm
  return {
    description: 'Use /api/integrations/llm or configure GROQ_API_KEY for AI features.',
    system: 'General',
    severity: 'info',
  };
}
