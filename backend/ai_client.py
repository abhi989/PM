import os
import httpx
import json
from typing import Optional
import logging

logger = logging.getLogger(__name__)

OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions"
MODEL = "openai/gpt-oss-120b:free"
TIMEOUT = 30.0


class AIClientError(Exception):
    pass


def get_api_key() -> str:
    api_key = os.getenv("OPENROUTER_API_KEY")
    if not api_key:
        raise AIClientError("OPENROUTER_API_KEY not found in environment")
    return api_key


async def get_completion(prompt: str, system_prompt: Optional[str] = None) -> str:
    api_key = get_api_key()
    
    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": prompt})
    
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    
    payload = {
        "model": MODEL,
        "messages": messages,
    }
    
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            logger.info(f"Calling OpenRouter with model {MODEL}")
            response = await client.post(
                OPENROUTER_API_URL,
                headers=headers,
                json=payload
            )
            response.raise_for_status()
            
            data = response.json()
            
            if "choices" not in data or len(data["choices"]) == 0:
                raise AIClientError("No completion returned from API")
            
            content = data["choices"][0]["message"]["content"]
            logger.info(f"Received response from OpenRouter: {len(content)} chars")
            return content
            
    except httpx.TimeoutException:
        logger.error("OpenRouter request timed out")
        raise AIClientError("AI request timed out")
    except httpx.HTTPStatusError as e:
        logger.error(f"OpenRouter API error: {e.response.status_code} - {e.response.text}")
        raise AIClientError(f"AI API error: {e.response.status_code}")
    except Exception as e:
        logger.error(f"Unexpected error calling OpenRouter: {str(e)}")
        raise AIClientError(f"AI request failed: {str(e)}")


async def get_json_completion(
    prompt: str, 
    system_prompt: Optional[str] = None,
    conversation_history: Optional[list[dict]] = None
) -> dict:
    api_key = get_api_key()
    
    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    
    if conversation_history:
        messages.extend(conversation_history)
    
    messages.append({"role": "user", "content": prompt})
    
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    
    payload = {
        "model": MODEL,
        "messages": messages,
    }
    
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            logger.info(f"Calling OpenRouter with model {MODEL}")
            response = await client.post(
                OPENROUTER_API_URL,
                headers=headers,
                json=payload
            )
            response.raise_for_status()
            
            data = response.json()
            
            if "choices" not in data or len(data["choices"]) == 0:
                raise AIClientError("No completion returned from API")
            
            content = data["choices"][0]["message"]["content"]
            
            if not content:
                raise AIClientError("AI returned empty response")
            
            logger.info(f"Received response from OpenRouter: {len(content)} chars")
            
            content = content.strip()
            
            if content.startswith("```json"):
                content = content[7:]
            if content.startswith("```"):
                content = content[3:]
            if content.endswith("```"):
                content = content[:-3]
            content = content.strip()
            
            try:
                parsed = json.loads(content)
                
                if not isinstance(parsed, dict):
                    raise AIClientError("AI response is not a JSON object")
                
                if "message" not in parsed:
                    logger.warning(f"AI response missing 'message' field, adding default")
                    parsed = {
                        "message": "I've processed your request.",
                        "board_updates": parsed.get("board_updates")
                    }
                
                return parsed
                
            except json.JSONDecodeError as e:
                logger.error(f"Failed to parse AI response as JSON: {content}")
                
                default_response = {
                    "message": "I encountered an error processing your request. Please try rephrasing or try again.",
                    "board_updates": None
                }
                return default_response
            
    except httpx.TimeoutException:
        logger.error("OpenRouter request timed out")
        raise AIClientError("AI request timed out")
    except httpx.HTTPStatusError as e:
        logger.error(f"OpenRouter API error: {e.response.status_code} - {e.response.text}")
        raise AIClientError(f"AI API error: {e.response.status_code}")
    except AIClientError:
        raise
    except Exception as e:
        logger.error(f"Unexpected error calling OpenRouter: {str(e)}")
        raise AIClientError(f"AI request failed: {str(e)}")
