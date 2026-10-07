package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
)

// Surepass Generate OTP Request/Response
type SurepassGenerateOTPReq struct {
	IdNumber string `json:"id_number"`
}

type SurepassGenerateOTPRes struct {
	Data struct {
		ClientId string `json:"client_id"`
	} `json:"data"`
	Success    bool   `json:"success"`
	Message    string `json:"message"`
	StatusCode int    `json:"status_code"`
}

// Surepass Submit OTP Request/Response
type SurepassSubmitOTPReq struct {
	ClientId string `json:"client_id"`
	Otp      string `json:"otp"`
}

type SurepassSubmitOTPRes struct {
	Data struct {
		ClientId      string `json:"client_id"`
		FullName      string `json:"full_name"`
		AadhaarNumber string `json:"aadhaar_number"`
		Dob           string `json:"dob"`
		Gender        string `json:"gender"`
		ProfileImage  string `json:"profile_image"`
	} `json:"data"`
	Success    bool   `json:"success"`
	Message    string `json:"message"`
	StatusCode int    `json:"status_code"`
}

const surepassAadhaarBaseURL = "https://kyc-api.surepass.io/api/v1/aadhaar-v2"
const surepassRCBaseURL = "https://kyc-api.surepass.app/api/v1/rc"

func surepassToken() string {
	if cfg != nil {
		if cfg.SurepassAPIToken != "" {
			return cfg.SurepassAPIToken
		}
		return cfg.SurepassAPIKey
	}
	return ""
}

func callSurepassAPI(method, fullURL string, body []byte) ([]byte, error) {
	token := surepassToken()
	if token == "" {
		return nil, fmt.Errorf("SUREPASS_API_TOKEN is not set")
	}

	req, err := http.NewRequest(method, fullURL, bytes.NewBuffer(body))
	if err != nil {
		return nil, err
	}

	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+token)

	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	respBody, _ := io.ReadAll(resp.Body)

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("surepass error (%d): %s", resp.StatusCode, string(respBody))
	}

	return respBody, nil
}

func surepassGenerateOTP(aadhaarNumber string) (string, error) {
	reqBody, _ := json.Marshal(SurepassGenerateOTPReq{IdNumber: aadhaarNumber})

	respBytes, err := callSurepassAPI("POST", surepassAadhaarBaseURL+"/generate-otp", reqBody)
	if err != nil {
		return "", err
	}

	var res SurepassGenerateOTPRes
	if err := json.Unmarshal(respBytes, &res); err != nil {
		return "", err
	}

	if !res.Success {
		return "", fmt.Errorf("surepass API error: %s", res.Message)
	}

	return res.Data.ClientId, nil
}

func surepassSubmitOTP(clientId, otp string) (*SurepassSubmitOTPRes, error) {
	reqBody, _ := json.Marshal(SurepassSubmitOTPReq{ClientId: clientId, Otp: otp})

	respBytes, err := callSurepassAPI("POST", surepassAadhaarBaseURL+"/submit-otp", reqBody)
	if err != nil {
		return nil, err
	}

	var res SurepassSubmitOTPRes
	if err := json.Unmarshal(respBytes, &res); err != nil {
		return nil, err
	}

	if !res.Success {
		return nil, fmt.Errorf("surepass API error: %s", res.Message)
	}

	return &res, nil
}

// Surepass DL Verification
const surepassDLBaseURL = "https://kyc-api.surepass.app/api/v1/driving-license"

type SurepassDLReq struct {
	IdNumber string `json:"id_number"`
	Dob      string `json:"dob"`
}

func surepassVerifyDL(dlNumber, dob string) (interface{}, error) {
	reqBody, _ := json.Marshal(SurepassDLReq{IdNumber: dlNumber, Dob: dob})

	respBytes, err := callSurepassAPI("POST", surepassDLBaseURL+"/driving-license", reqBody)
	if err != nil {
		return nil, err
	}

	var res map[string]interface{}
	if err := json.Unmarshal(respBytes, &res); err != nil {
		return nil, err
	}

	if success, ok := res["success"].(bool); ok && !success {
		message := "Unknown error"
		if msg, ok := res["message"].(string); ok {
			message = msg
		}
		return nil, fmt.Errorf("surepass API error: %s", message)
	}

	return res["data"], nil
}

// Surepass RC Verification
type SurepassRCReq struct {
	IdNumber string `json:"id_number"`
}

type SurepassRCRes struct {
	Data struct {
		ClientId string `json:"client_id"`
		Status   string `json:"status"` // Optional, depends on response
	} `json:"data"`
	Success    bool   `json:"success"`
	Message    string `json:"message"`
	StatusCode int    `json:"status_code"`
}

func surepassVerifyRC(rcNumber string) (interface{}, error) {
	reqBody, _ := json.Marshal(SurepassRCReq{IdNumber: rcNumber})

	respBytes, err := callSurepassAPI("POST", surepassRCBaseURL+"/rc-full", reqBody)
	if err != nil {
		return nil, err
	}

	// Since we don't know the exact struct of the data field, we can return a generic map for now,
	// or unmarshal to SurepassRCRes if we only care about success
	var res map[string]interface{}
	if err := json.Unmarshal(respBytes, &res); err != nil {
		return nil, err
	}

	if success, ok := res["success"].(bool); ok && !success {
		message := "Unknown error"
		if msg, ok := res["message"].(string); ok {
			message = msg
		}
		return nil, fmt.Errorf("surepass API error: %s", message)
	}

	return res["data"], nil
}

// Surepass Face Liveness Verification
const surepassFaceLivenessURL = "https://kyc-api.surepass.app/api/v1/ocr/face-liveness-v5"

func surepassVerifyFaceLiveness(filePath string) (interface{}, error) {
	file, err := os.Open(filePath)
	if err != nil {
		return nil, err
	}
	defer file.Close()

	body := &bytes.Buffer{}
	writer := multipart.NewWriter(body)

	part, err := writer.CreateFormFile("file", filepath.Base(filePath))
	if err != nil {
		return nil, err
	}

	if _, err = io.Copy(part, file); err != nil {
		return nil, err
	}

	writer.Close()

	token := cfg.SurepassAPIToken
	if token == "" {
		return nil, fmt.Errorf("SUREPASS_API_TOKEN is not set in environment")
	}

	req, err := http.NewRequest("POST", surepassFaceLivenessURL, body)
	if err != nil {
		return nil, err
	}

	req.Header.Set("Content-Type", writer.FormDataContentType())
	req.Header.Set("Authorization", "Bearer "+token)

	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	respBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	var res map[string]interface{}
	if err := json.Unmarshal(respBytes, &res); err != nil {
		return nil, err
	}

	if success, ok := res["success"].(bool); ok && !success {
		message := "Unknown error"
		if msg, ok := res["message"].(string); ok {
			message = msg
		}
		return nil, fmt.Errorf("surepass face liveness failed: %s", message)
	}

	return res["data"], nil
}

// Surepass Digilocker Initialize
type SurepassDigilockerInitReq struct {
	Data struct {
		SignupFlow     bool   `json:"signup_flow"`
		RedirectUrl    string `json:"redirect_url"`
		SkipMainScreen bool   `json:"skip_main_screen"`
	} `json:"data"`
}

type SurepassDigilockerInitRes struct {
	Data struct {
		ClientId      string  `json:"client_id"`
		Token         string  `json:"token"`
		ExpirySeconds float64 `json:"expiry_seconds"`
		Url           string  `json:"url"`
	} `json:"data"`
	StatusCode  int    `json:"status_code"`
	MessageCode string `json:"message_code"`
	Message     string `json:"message"`
	Success     bool   `json:"success"`
}

func surepassDigilockerInit(signupFlow bool) (*SurepassDigilockerInitRes, error) {
	reqData := SurepassDigilockerInitReq{}
	reqData.Data.SignupFlow = signupFlow
	reqData.Data.RedirectUrl = "https://google.com"
	reqData.Data.SkipMainScreen = false

	reqBody, _ := json.Marshal(reqData)

	respBytes, err := callSurepassAPI("POST", "https://kyc-api.surepass.app/api/v1/digilocker/initialize", reqBody)
	if err != nil {
		return nil, err
	}

	var res SurepassDigilockerInitRes
	if err := json.Unmarshal(respBytes, &res); err != nil {
		return nil, err
	}

	if !res.Success {
		return nil, fmt.Errorf("surepass API error: %s", res.Message)
	}

	return &res, nil
}

// Surepass Digilocker Download Aadhaar
func surepassDigilockerDownloadAadhaar(clientId string) (map[string]interface{}, error) {
	url := fmt.Sprintf("https://kyc-api.surepass.app/api/v1/digilocker/download-aadhaar/%s", clientId)

	respBytes, err := callSurepassAPI("GET", url, nil)
	if err != nil {
		return nil, err
	}

	var res map[string]interface{}
	if err := json.Unmarshal(respBytes, &res); err != nil {
		return nil, err
	}

	if success, ok := res["success"].(bool); ok && !success {
		message := "Unknown error"
		if msg, ok := res["message"].(string); ok {
			message = msg
		}
		return nil, fmt.Errorf("surepass API error: %s", message)
	}

	if data, ok := res["data"].(map[string]interface{}); ok {
		return data, nil
	}

	return nil, fmt.Errorf("unexpected response format from surepass")
}
