import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Form, Input, Radio } from 'antd';
import type { FormInstance, RadioChangeEvent } from 'antd';
import { CameraType, WebcamInfo } from '../types/api';
import { WebcamDeviceSelector } from './WebcamDeviceSelector';
import { apiClient } from '../services/api';
import { queryKeys } from '../query/keys';

interface CameraFormProps {
  form: FormInstance;
  selectedSite: number | null;
}

export const CameraForm: React.FC<CameraFormProps> = ({
  form,
  selectedSite,
}) => {
  const [manualInputMode, setManualInputMode] = useState(false);
  const cameraType = Form.useWatch('camera_type', form);

  const {
    data: webcamsData,
    isLoading: webcamsLoading,
    refetch: refetchWebcams,
  } = useQuery({
    queryKey: queryKeys.webcams(selectedSite),
    queryFn: async () => {
      const response = await apiClient.getWebcams(selectedSite as number);
      return response;
    },
    enabled: selectedSite !== null && cameraType === CameraType.WEBCAM,
  });

  const effectiveWebcams: WebcamInfo[] = webcamsData?.devices || [];
  const effectiveWebcamSource = webcamsData?.source || 'none';
  const effectiveManualMode =
    webcamsData?.manual_input_required ?? manualInputMode;

  return (
    <>
      <Form.Item
        name="name"
        label="Camera Name"
        rules={[{ required: true, message: 'Please input camera name!' }]}
      >
        <Input placeholder="e.g. Entrance Camera" />
      </Form.Item>

      <Form.Item
        name="camera_type"
        label="Camera Type"
        rules={[{ required: true, message: 'Please select camera type!' }]}
      >
        <Radio.Group
          onChange={async (e: RadioChangeEvent) => {
            if (e.target.value === CameraType.WEBCAM) {
              await refetchWebcams();
            }
          }}
        >
          <Radio value={CameraType.RTSP}>RTSP Camera</Radio>
          <Radio value={CameraType.WEBCAM}>Webcam</Radio>
        </Radio.Group>
      </Form.Item>

      <Form.Item noStyle shouldUpdate={true}>
        {({ getFieldValue }) => {
          const cameraType = getFieldValue('camera_type');

          if (cameraType === CameraType.RTSP) {
            return (
              <Form.Item
                name="rtsp_url"
                label="RTSP URL"
                rules={[{ required: true, message: 'Please input RTSP URL!' }]}
              >
                <Input placeholder="e.g. rtsp://192.168.1.100:554/stream" />
              </Form.Item>
            );
          }

          if (cameraType === CameraType.WEBCAM) {
            return (
              <Form.Item
                name="device_index"
                label="Webcam Device"
                tooltip="Select the physical webcam device. Device index matches system enumeration."
                rules={[
                  {
                    required: true,
                    message: 'Please select or enter a webcam device index!',
                  },
                ]}
              >
                <WebcamDeviceSelector
                  webcams={effectiveWebcams}
                  webcamsLoading={webcamsLoading}
                  webcamSource={effectiveWebcamSource}
                  manualInputMode={effectiveManualMode}
                  onManualInputModeChange={setManualInputMode}
                  onDropdownVisibleChange={async (open: boolean) => {
                    if (open && effectiveWebcams.length === 0) {
                      await refetchWebcams();
                    }
                  }}
                />
              </Form.Item>
            );
          }

          return null;
        }}
      </Form.Item>
    </>
  );
};
